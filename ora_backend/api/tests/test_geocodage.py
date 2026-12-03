"""Géolocalisation des villes des pôles (carte des implantations)."""
from unittest.mock import patch

from core.services.geocoding import geocode_ville_du_pole


def _reponse(*communes):
    """Réponse simulée de api-adresse.data.gouv.fr : (code INSEE, lon, lat)."""
    class R:
        def raise_for_status(self):
            pass

        def json(self):
            return {'features': [
                {'properties': {'citycode': code}, 'geometry': {'coordinates': [lon, lat]}}
                for code, lon, lat in communes
            ]}
    return R()


def test_homonyme_choisi_dans_un_departement_du_pole():
    """« Clermont » du pôle 63 = Clermont-Ferrand, pas Clermont (Oise)."""
    reponse = _reponse(('60157', 2.4, 49.4), ('40084', -0.9, 43.6), ('63113', 3.1, 45.8))
    with patch('core.services.geocoding.requests.get', return_value=reponse):
        assert geocode_ville_du_pole('Clermont', ['63']) == (45.8, 3.1)


def test_sans_commune_dans_le_pole_on_garde_la_premiere():
    reponse = _reponse(('60157', 2.4, 49.4), ('40084', -0.9, 43.6))
    with patch('core.services.geocoding.requests.get', return_value=reponse):
        assert geocode_ville_du_pole('Clermont', ['75']) == (49.4, 2.4)


def test_metropole_de_on_cherche_la_ville():
    with patch('core.services.geocoding.requests.get', return_value=_reponse(('69123', 4.8, 45.7))) as get:
        assert geocode_ville_du_pole('Métropole de Lyon', ['69']) == (45.7, 4.8)
    assert get.call_args.kwargs['params']['q'] == 'Lyon'


def test_service_indisponible():
    with patch('core.services.geocoding.requests.get', side_effect=TimeoutError):
        assert geocode_ville_du_pole('Lyon', ['69']) is None
