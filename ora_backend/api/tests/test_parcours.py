"""
Parcours clés de bout en bout, avec les mails automatiques.

Les mails partent dans des tâches de fond (threads) qui lisent la base :
ces tests utilisent donc de vraies transactions (transaction=True) et
attendent l'arrivée des mails dans mail.outbox.
"""
import threading
import time
from unittest.mock import patch

import pytest
from django.core import mail
from rest_framework.test import APIClient

from core.models import AcceptanceMentorat, EvaluationMentor, Mentorat, YoungRequest
from api.tests.factories import (
    AnimateurFactory, AssociationFactory, MentorFactory, MentoratFactory,
    PoleFactory, YoungRequestFactory,
)

pytestmark = pytest.mark.django_db(transaction=True)


def attendre_mails(n, timeout=10):
    """Attend que n mails soient partis (envoyés en arrière-plan)."""
    fin = time.time() + timeout
    while len(mail.outbox) < n and time.time() < fin:
        time.sleep(0.05)
    alertes = [m for m in mail.outbox if m.subject.startswith('[OPORA ALERTE]')]
    assert not alertes, "Erreur interne pendant le test :\n" + "\n".join(
        f"{m.subject}\n{m.body[:1500]}" for m in alertes)
    return list(mail.outbox)


def client_pour(user=None):
    c = APIClient()
    if user:
        c.force_authenticate(user=user)
    return c


@pytest.fixture(autouse=True)
def pas_de_geocodage():
    """Pas d'appel réseau à l'API adresse pendant les tests."""
    with patch('api.views.public.young_request.geocode_commune', return_value=None), \
         patch('api.views.pole.requests.geocode_commune', return_value=None):
        yield


@pytest.fixture(autouse=True)
def attendre_taches_de_fond():
    """
    Chaque test attend la fin de ses propres tâches de fond (mails,
    géocodage) avant de se terminer. Sinon, sur une machine lente (GitHub),
    une tâche en retard tourne pendant le test suivant, après le vidage de
    la base : elle échoue, et le mail d'alerte qui en résulte se retrouve
    dans la boîte du test suivant.
    """
    avant = set(threading.enumerate())
    yield
    for t in set(threading.enumerate()) - avant:
        t.join(timeout=15)


@pytest.fixture
def pole():
    """Un pôle avec son ACP et un AP de la même association."""
    p = PoleFactory(code='69')
    assoc = AssociationFactory()
    acp = AnimateurFactory(pole=p, association=assoc, is_acp=True, is_ap=False)
    ap = AnimateurFactory(pole=p, association=assoc, is_acp=False, is_ap=True)
    return {'pole': p, 'association': assoc, 'acp': acp, 'ap': ap}


# ─── Nouvelle demande d'un jeune → mail à l'ACP ─────────────────────────────

def test_demande_publique_previent_acp(pole):
    """Régression : la date prévisionnelle faisait planter le mail en silence."""
    r = client_pour().post('/api/public/demande/', {
        'first_name': 'Léa', 'last_name': 'Martin', 'email': 'lea@test.fr',
        'needs_description': 'Besoin d\'aide', 'pole_id': pole['pole'].id,
        'situation': 'apprentissage', 'date_previsionnelle': '2027-06-30',
        'birth_date': '2005-03-01', 'commune': 'Lyon', 'code_postal': '69001',
    }, format='json')
    assert r.status_code == 201

    mails = attendre_mails(1)
    assert len(mails) == 1
    assert mails[0].to == [pole['acp'].email]
    assert 'nouvelle demande' in mails[0].subject
    assert '30/06/2027' in mails[0].body


def test_demande_creee_par_ap_previent_acp(pole):
    r = client_pour(pole['ap'].user).post('/api/pole/requests/', {
        'first_name': 'Tom', 'last_name': 'Durand', 'needs_description': 'Aide',
    }, format='json')
    assert r.status_code == 201

    mails = attendre_mails(1)
    assert [m.to for m in mails] == [[pole['acp'].email]]


# ─── Affectation → mail au mentor → acceptation / refus ─────────────────────

def _affecter(pole):
    mentor = MentorFactory(pole=pole['pole'], association=pole['association'])
    demande = YoungRequestFactory(pole=pole['pole'], status='NEW')
    r = client_pour(pole['acp'].user).post('/api/pole/matching/assign/', {
        'mentor_id': mentor.id, 'request_id': demande.id,
    }, format='json')
    assert r.status_code == 201, r.data

    mails = attendre_mails(1)
    assert mails[0].to == [mentor.email]
    assert 'accepter-mentorat' in mails[0].body
    assert 'barre d\'adresse de ton navigateur' in mails[0].body
    mail.outbox.clear()

    acceptance = AcceptanceMentorat.objects.get(mentorat_id=r.data['mentorat_id'])
    return mentor, demande, acceptance


def test_mentor_accepte(pole):
    mentor, demande, acceptance = _affecter(pole)

    r = client_pour().post(f'/api/public/accepter-mentorat/{acceptance.token}/',
                           {'action': 'accept'}, format='json')
    assert r.status_code == 200 and r.data['statut'] == 'ACCEPTE'

    mentorat = Mentorat.objects.get(young_request=demande)
    assert mentorat.status == 'ACTIVE'
    demande.refresh_from_db()
    assert demande.status == 'ASSIGNED'
    mentor.refresh_from_db()
    assert mentor.disponibilite_reelle == mentor.max_capacity - 1

    mails = attendre_mails(1)
    assert mails[0].to == [pole['ap'].email]          # l'AP chargé du suivi
    assert 'ACCEPTÉ' in mails[0].subject


def test_mentor_refuse(pole):
    _, demande, acceptance = _affecter(pole)

    r = client_pour().post(f'/api/public/accepter-mentorat/{acceptance.token}/',
                           {'action': 'refuse'}, format='json')
    assert r.status_code == 200 and r.data['statut'] == 'REFUSE'

    assert not Mentorat.objects.filter(young_request=demande).exists()
    demande.refresh_from_db()
    assert demande.status == 'NEW'                     # de nouveau affectable

    mails = attendre_mails(1)
    assert mails[0].to == [pole['acp'].email]          # celui qui a affecté
    assert 'REFUSÉ' in mails[0].subject


# ─── Clôture → évaluation par le jeune → mail à l'ACP ───────────────────────

def _mentorat_a_cloturer(pole, motif):
    mentor = MentorFactory(pole=pole['pole'], association=pole['association'])
    demande = YoungRequestFactory(pole=pole['pole'], status='ASSIGNED', email='jeune@test.fr')
    return MentoratFactory(
        mentor=mentor, young_request=demande, pole=pole['pole'],
        ap_responsable=pole['ap'], status='ACTIVE',
        cloture_en_attente=True, cloture_action_demandee='CLOSED',
        cloture_reason_demandee=motif,
    )


def test_cloture_puis_evaluation(pole):
    mentorat = _mentorat_a_cloturer(pole, 'OBJECTIVE_REACHED')

    r = client_pour(pole['ap'].user).post(
        f'/api/ap/mentorats/{mentorat.id}/confirmer-cloture/',
        {'action': 'confirm', 'message': 'Bravo pour ton diplôme !'}, format='json')
    assert r.status_code == 200, r.data
    mentorat.refresh_from_db()
    assert mentorat.status == 'CLOSED'

    # Mail au jeune : dates, message de l'animateur, lien d'évaluation, signature du pôle
    mails = attendre_mails(1)
    corps = mails[0].body
    assert mails[0].to == ['jeune@test.fr']
    assert f"Bonjour {mentorat.young_request.first_name}\n" in corps
    assert f"s'est achevé le {mentorat.closed_at.strftime('%d/%m/%Y')}" in corps
    assert 'Bravo pour ton diplôme !' in corps
    assert 'au seul responsable du Pôle 69' in corps
    assert '/evaluer-mentor/' in corps
    assert corps.rstrip().endswith('Pôle 69\nORA\nobjectifreussirapprentissage.eu')
    mail.outbox.clear()

    # Le jeune répond
    ev = EvaluationMentor.objects.get(mentorat=mentorat)
    r = client_pour().post(f'/api/public/evaluation/{ev.token}/', {
        'rating_objectifs': 5, 'rating_accompagnement': 4, 'rating_recommandation': 5,
        'comment': 'Commentaire confidentiel',
    }, format='json')
    assert r.status_code == 200

    # L'ACP reçoit les résultats, commentaire compris
    mails = attendre_mails(1)
    assert mails[0].to == [pole['acp'].email]
    assert 'Commentaire confidentiel' in mails[0].body

    # Le mentor voit les notes, mais jamais le commentaire (RGPD)
    r = client_pour(mentorat.mentor.user).get('/api/mentor/dashboard/')
    assert r.status_code == 200
    historique = r.data['mentorats']['historique']
    evaluation = next(h['evaluation'] for h in historique if h['evaluation'])
    assert evaluation['rating_objectifs'] == 5
    assert 'comment' not in evaluation
    assert 'Commentaire confidentiel' not in str(r.data)


def test_cloture_sans_contact_pas_de_mail_au_jeune(pole):
    mentorat = _mentorat_a_cloturer(pole, 'NO_CONTACT')

    r = client_pour(pole['ap'].user).post(
        f'/api/ap/mentorats/{mentorat.id}/confirmer-cloture/', {'action': 'confirm'}, format='json')
    assert r.status_code == 200
    time.sleep(1)
    assert mail.outbox == []
    assert not EvaluationMentor.objects.filter(mentorat=mentorat).exists()


# ─── Droits de l'AP sur les mentors ─────────────────────────────────────────

def test_ap_desactive_definitivement_mentor_de_son_association(pole):
    mentor = MentorFactory(pole=pole['pole'], association=pole['association'])
    r = client_pour(pole['ap'].user).patch(f'/api/pole/mentors/{mentor.id}/', {
        'archive': True, 'archive_reason': 'Abandon',
    }, format='json')
    assert r.status_code == 200, r.data
    mentor.refresh_from_db()
    assert mentor.archived_at is not None and mentor.is_active is False


def test_ap_ne_touche_pas_aux_mentors_d_une_autre_association(pole):
    autre = MentorFactory(pole=pole['pole'], association=AssociationFactory())
    r = client_pour(pole['ap'].user).patch(f'/api/pole/mentors/{autre.id}/', {
        'archive': True, 'archive_reason': 'Abandon',
    }, format='json')
    assert r.status_code == 403
    autre.refresh_from_db()
    assert autre.archived_at is None


# ─── Surveillance ───────────────────────────────────────────────────────────

def test_adresse_de_sante():
    r = client_pour().get('/api/health/')
    assert r.status_code == 200 and r.json() == {'status': 'ok'}


# ─── Suppression d'un pôle ──────────────────────────────────────────────────

def _cn_complet():
    from api.tests.factories import CNMemberFactory
    return CNMemberFactory(cn_acces_complet=True).user


def test_pole_avec_donnees_ne_peut_pas_etre_supprime(pole):
    """Supprimer le pôle effacerait en cascade animateurs, mentors, demandes…"""
    from core.models import Animateur, Pole
    MentorFactory(pole=pole['pole'], association=pole['association'])
    r = client_pour(_cn_complet()).delete(f"/api/poles/{pole['pole'].id}/")
    assert r.status_code == 409
    assert 'Inactif' in r.data['error'] and 'mentor' in r.data['error']
    assert Pole.objects.filter(id=pole['pole'].id).exists()
    assert Animateur.objects.filter(pole=pole['pole']).count() == 2


def test_pole_vide_peut_etre_supprime():
    """Régression : le journal d'audit faisait échouer la suppression."""
    from core.models import AuditLog, Pole
    vide = PoleFactory(code='971')
    r = client_pour(_cn_complet()).delete(f'/api/poles/{vide.id}/')
    assert r.status_code == 204
    assert not Pole.objects.filter(id=vide.id).exists()
    trace = AuditLog.objects.get(action='DELETE', model_name='Pole', object_id=str(vide.id))
    assert trace.pole is None and trace.pole_name == '971'


# ─── Suppression d'un mentorat (admin) ──────────────────────────────────────

def test_admin_supprime_mentorat_cloture_avec_evaluation(pole, client):
    """Régression : la page de confirmation plantait (évaluation liée)."""
    from django.contrib.auth import get_user_model
    mentorat = _mentorat_a_cloturer(pole, 'OBJECTIVE_REACHED')
    mentorat.status = 'CLOSED'
    mentorat.save()
    EvaluationMentor.create_for_mentorat(mentorat)
    admin = get_user_model().objects.create_superuser(email='admin@test.fr', password='x')
    client.force_login(admin)

    url = f'/shams/core/mentorat/{mentorat.id}/delete/'
    assert client.get(url).status_code == 200
    assert client.post(url, {'post': 'yes'}).status_code == 302
    assert not Mentorat.objects.filter(id=mentorat.id).exists()
    assert not EvaluationMentor.objects.filter(mentorat_id=mentorat.id).exists()
