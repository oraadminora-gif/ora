# Guide de reprise du site ORA (OPORA)

Ce guide permet à une personne qui découvre le projet d'en assurer le
fonctionnement au quotidien : mettre à jour le site, surveiller,
sauvegarder, entretenir et réagir en cas de panne.

> Aucun mot de passe ne figure ici (le dépôt GitHub est **public**).
> Les accès se transmettent de personne à personne (voir § 3).

Site : https://objectifreussirapprentissage.eu — dernière mise à jour du guide : 02/12/2026.

## 0. Parcours complet pour une nouvelle personne (dans l'ordre)

| # | Étape | Où | Section |
|---|---|---|---|
| 1 | Comprendre le projet | ce guide | § 1 et 2 |
| 2 | Recevoir ses accès (GitHub, Hetzner, Google, Brevo, UptimeRobot…) | navigateur | § 3 |
| 3 | Préparer son PC : Git, clé SSH, récupérer le projet | PC | § 4 |
| 4 | Faire autoriser sa clé sur le serveur (sans dépendre d'un autre PC) | GitHub + console Hetzner | § 3 bis |
| 5 | *(si elle modifie le code)* Installer le projet pour le tester sur son PC | PC | § 4 bis |
| 6 | Mettre le site à jour (valider un déploiement) | GitHub | § 5 |
| 7 | Connaître les sauvegardes et savoir en récupérer une | Drive / serveur | § 6 |
| 8 | Recevoir les alertes | Gmail, UptimeRobot | § 7 |
| 9 | Faire l'entretien mensuel | PC → serveur | § 8 |
| 10 | Savoir réagir à une panne | — | § 9 |

Ce qui est rangé **hors du projet** (enveloppe / gestionnaire de mots de
passe, jamais sur GitHub) : mot de passe root du serveur, phrase secrète de
chiffrement des sauvegardes, codes de secours de la double authentification
(GitHub, Hetzner, Google).

---

## 1. État du projet en bref

### Ce qui est solide

- **Technologies répandues et durables** : Django (Python) pour le serveur,
  React pour les pages, PostgreSQL pour la base de données. N'importe quel
  développeur web les connaît.
- **Versions maintenues longtemps** : Django 5.2 LTS (sécurité assurée
  jusqu'en avril 2028), Ubuntu 24.04 LTS (2029), Python 3.12 (2028),
  PostgreSQL 16 (2028), Node.js 22 (2027).
- **Données protégées** : sauvegarde chaque nuit et avant chaque mise à
  jour ; **copie chiffrée chaque nuit sur Google Drive** (90 jours, avec le
  fichier de secrets du serveur), donc hors du serveur et sans dépendre
  d'aucun PC ; récupération depuis le Drive **testée le 03/12/2026** sur un
  second PC ; purge RGPD automatique ; journal d'audit (qui a fait quoi).
- **Aucun PC indispensable** : le code s'envoie et se déploie depuis
  n'importe quel PC (deux sont installés) ; l'accès au serveur peut être
  rouvert depuis un simple navigateur (GitHub + console Hetzner, § 3 bis).
- **Mises en ligne contrôlées** : une trentaine de tests automatiques
  tournent avant chaque mise en ligne ; un test en échec bloque tout. Une
  personne valide d'un clic.
- **Surveillance** : un mail arrive en cas d'erreur sur le site ou d'échec
  de la copie Google Drive, et UptimeRobot prévient en moins de 5 minutes
  si le site est hors ligne.
- **Serveur sain** (bilan du 02/12/2026) : à jour, sécurisé (pare-feu,
  blocage automatique des attaques, connexion par clés uniquement,
  certificat HTTPS automatique).

### Ce qui reste fragile

1. **Tout repose sur trois comptes en ligne et une enveloppe.**
   - Les comptes **GitHub**, **Hetzner** et **Google** (ora.adminora) sont
     désormais les clés de tout : les perdre, c'est perdre le code, le
     serveur ou les sauvegardes. → Double authentification activée et
     codes de secours imprimés *(à faire)*.
   - La **phrase secrète de chiffrement** : sans elle, les copies du Drive
     sont illisibles si le serveur disparaît. → Notée dans l'enveloppe avec
     le mot de passe root et les codes de secours *(à vérifier)*.
2. **Peu de personnes connaissent le site.**
   - Le savoir-faire repose encore sur une ou deux personnes : ce guide et
     la transmission des accès (§ 3) servent à réduire ce risque.
   - La reconstruction complète d'un **serveur neuf** (serveur perdu)
     n'a jamais été pratiquée : elle est documentée, mais reste un travail
     de développeur.
3. **Les tests ne couvrent qu'une partie du site.**
   - Les tests vérifient les parcours principaux côté serveur (demande
     d'un jeune, affectation, acceptation, clôture, évaluation, mails, droits).
     Les pages elles-mêmes (affichage, boutons) ne sont pas testées
     automatiquement.
   - Le code des pages est en revanche **vérifié automatiquement** (types) :
     les 54 avertissements ont été corrigés le 03/12/2026, et GitHub bloque
     désormais toute mise en ligne qui en réintroduirait.

### Points de vigilance (moins urgents)

- **Brevo gratuit = 300 mails par jour.** Suffisant aujourd'hui ; à surveiller
  si l'activité grandit fortement.
- **Bibliothèque `xlsx`** (exports Excel) : faille connue sans correctif, mais
  non exploitable ici (le site écrit des fichiers Excel, il n'en lit jamais).
- **Avant avril 2028** : passer à la version LTS suivante de Django
  (quelques jours de travail pour un développeur).
- **Nom de domaine** : bureau d'enregistrement et date de renouvellement à
  noter (§ 3) ; activer le renouvellement automatique — s'il expire, le
  site disparaît.
- **Accès Google de la copie Drive** : il peut expirer (changement de mot
  de passe Google, accès retiré). Un mail d'alerte le signale ; la remise
  en route prend 5 minutes (§ 6).

---

## 2. Comment le site fonctionne (vue d'ensemble)

```
 Visiteurs / membres
        │  https://objectifreussirapprentissage.eu
        ▼
 ┌─────────────── Serveur Hetzner (Ubuntu) ───────────────┐
 │  nginx  →  pages du site (React)                        │
 │         →  /api/ : application Django (gunicorn, « ora ») │
 │                       │                                 │
 │                  PostgreSQL (base « ora_db »)            │
 │  Tâches automatiques : sauvegarde 2h00, purges RGPD et   │
 │  journal d'audit (le 1er du mois), mises à jour de       │
 │  sécurité, renouvellement HTTPS                          │
 └────────────────────────────────────────────────────────┘
        │ mails                       ▲ mise à jour (après validation)
        ▼                             │
     Brevo (envoi)               GitHub (code + vérifications)
```

| Élément | Rôle | Où |
|---|---|---|
| **GitHub** | Code du site, historique, vérifications automatiques, déclenchement des mises en ligne | github.com/oraadminora-gif/ora |
| **Serveur Hetzner** | Fait tourner le site et la base de données | console.hetzner.com |
| **Brevo** | Envoie les mails automatiques (300/jour gratuits) | app.brevo.com |
| **UptimeRobot** | Vérifie toutes les 5 min que le site répond | uptimerobot.com |
| **Gmail ora.adminora@gmail.com** | Reçoit alertes, demandes RGPD, formulaire de contact | gmail.com |
| **PC de l'administrateur** | Copie des sauvegardes, développement | dossier `D:\M1_NEXA\ORA_Site` |

Les mails automatiques envoyés par le site sont décrits dans le
[manuel utilisateur](MANUEL_UTILISATEUR.md).

---

## 3. Les accès à transmettre

Liste de tout ce que la personne qui reprend doit obtenir. **Chacun a ses
propres identifiants** quand c'est possible : on ne partage jamais son mot
de passe personnel.

| Accès | Comment le donner | Pourquoi |
|---|---|---|
| **GitHub** | Elle crée son compte. Dépôt → Settings → Collaborators → *Add people*. Puis Settings → Environments → `production` → ajouter son compte dans *Required reviewers*. | Modifier le code, valider les mises en ligne |
| **Serveur (SSH)** | Elle génère sa clé (§ 4) et la dépose sur **son** compte GitHub. On l'autorise ensuite sur le serveur (§ 3 bis) — sans avoir besoin d'un PC déjà autorisé. | Bilans, entretien, dépannage |
| **Hetzner** (hébergeur) | Console Hetzner → projet → *Security / Members* : l'inviter | Facturation, console de secours si SSH ne répond plus, redémarrage forcé |
| **Nom de domaine** | Chez le bureau d'enregistrement du domaine *(à renseigner : ……………)* | Renouvellement annuel du domaine — **s'il expire, le site disparaît** |
| **Brevo** | Paramètres → Utilisateurs → inviter (ou transmettre l'accès au compte) | Quotas, journaux d'envoi des mails |
| **UptimeRobot** | Transmettre l'accès au compte (l'offre gratuite n'a pas de membres d'équipe), ou ajouter son e-mail comme destinataire des alertes | Être prévenu des pannes |
| **Gmail ora.adminora** | Transmettre l'accès, ou créer un transfert automatique vers sa boîte | Alertes `[OPORA ALERTE]`, demandes RGPD, **Google Drive des sauvegardes chiffrées** (§ 6) |
| **Fichier de secrets du serveur** | Déjà sur le serveur : `/var/www/ora/.env`. Une copie existe sur le PC : `deploy/.env.production` (jamais sur GitHub). À transmettre **en main propre ou par un canal chiffré**. | Mots de passe base de données, Brevo, clé secrète Django |

Pour **retirer** un accès : GitHub → Collaborators → *Remove* ; serveur →
supprimer la ligne de sa clé dans `/root/.ssh/authorized_keys`.

### 3 bis. Autoriser un PC sur le serveur sans dépendre d'un autre PC

Le serveur n'accepte **que des clés** depuis internet (connexion par mot
de passe désactivée le 02/12/2026). Les deux seules choses indispensables
sont donc les comptes **GitHub** et **Hetzner**, accessibles depuis
n'importe quel navigateur. Protégez-les : double authentification activée
et **codes de secours imprimés**, rangés avec le mot de passe root.

1. **Sur le PC** : créer la clé (§ 4, étape 2) puis afficher sa partie
   publique : `Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub`
2. **Sur GitHub** (compte de la personne) : photo de profil → *Settings* →
   *SSH and GPG keys* → *New SSH key* → coller la ligne. (Pas dans
   « Deploy keys » du dépôt.) Vérifier : `https://github.com/<son-compte>.keys`
   doit afficher la clé.
3. **Sur le serveur**, par l'un de ces deux moyens :
   - depuis un PC déjà autorisé : `ssh root@objectifreussirapprentissage.eu`
   - **sinon**, console de secours Hetzner : console.hetzner.cloud → le
     serveur → icône `>_` → login `root` + mot de passe root (onglet
     *Rescue* → *Reset root password* si on ne l'a plus ; à noter hors de
     GitHub).

   puis taper (remplacer `oraadminora-gif` par le compte GitHub de la personne) :
   ```bash
   curl -fsSL github.com/oraadminora-gif.keys >> /root/.ssh/authorized_keys
   ```
   Bien mettre **deux** `>` (un seul effacerait les autres accès, dont
   celui du déploiement) et `-fsSL` avec deux majuscules. Dans la console
   Hetzner, le copier-coller ne marche pas et `@` (AltGr) ne s'affiche
   pas : ne pas écrire `https://`, la commande ci-dessus n'en a pas besoin.
4. **Vérifier** : `tail -n 1 /root/.ssh/authorized_keys` commence par
   `ssh-ed25519`, puis depuis le PC : `ssh root@objectifreussirapprentissage.eu`
   (répondre `yes` la première fois).

⚠️ Ne jamais supprimer la ligne `command="bash /var/www/ora/deploy/update.sh"…
github-actions-deploy-ora` : c'est la clé du déploiement automatique.

---

## 4. Préparer son poste (une seule fois)

Sur un PC Windows :

1. **Installer Git** : https://git-scm.com/download/win (options par défaut).
   Il fournit aussi « Git Bash », utilisé pour certains scripts et pour
   déchiffrer une sauvegarde (§ 6). `ssh` est déjà inclus dans Windows.
2. **Créer sa clé SSH** (dans PowerShell) :
   ```powershell
   ssh-keygen -t ed25519 -C "prenom.nom"
   ```
   Appuyer sur Entrée à chaque question. La clé **publique** est le
   fichier `C:\Users\<vous>\.ssh\id_ed25519.pub` : la déposer sur GitHub
   puis l'autoriser sur le serveur (§ 3 bis). Ne jamais donner le fichier
   sans `.pub`.
3. **Récupérer le projet** :
   ```powershell
   cd D:\
   git clone https://github.com/oraadminora-gif/ora.git ORA_Site
   cd ORA_Site
   git config --global user.name "Prénom Nom"
   git config --global user.email "adresse-du-compte-github"
   git config --global core.autocrlf true
   ```
   Au premier `git push`, une fenêtre de connexion GitHub s'ouvre (« Sign
   in with your browser »). Règle avec plusieurs PC : toujours `git pull`
   avant de commencer, `git push` quand on a fini.
4. **Tester l'accès au serveur** (une fois la clé ajoutée) :
   ```powershell
   ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh"
   ```
   À la première connexion, répondre `yes`.

### 4 bis. Installer le projet pour le modifier et le tester sur son PC

Nécessaire seulement pour **changer le code** (pas pour valider des mises en
ligne ni faire l'entretien). Compter une heure la première fois.

1. **Installer** (options par défaut) :
   - **Python 3.12** : https://www.python.org/downloads/ — cocher
     « *Add python.exe to PATH* » ;
   - **Node.js 22 LTS** : https://nodejs.org/ ;
   - **PostgreSQL 16** : https://www.postgresql.org/download/windows/ —
     noter le mot de passe choisi pour l'utilisateur `postgres`.

   Fermer puis rouvrir PowerShell après les installations.
2. **Créer la base locale** : ouvrir **pgAdmin** (installé avec
   PostgreSQL) → *Servers* → *PostgreSQL 16* (mot de passe `postgres`) →
   clic droit *Databases* → *Create* → *Database…* → nom `ora_db` → *Save*.
3. **Installer le backend** (PowerShell, dans le dossier du projet) :
   ```powershell
   py -3.12 -m venv .venv
   .venv\Scripts\python.exe -m pip install -r ora_backend\requirements.txt
   copy ora_backend\.env.example ora_backend\.env
   notepad ora_backend\.env
   ```
   Dans le Bloc-notes : mettre le mot de passe `postgres` dans
   `DEV_DB_PASSWORD`, une longue suite de caractères au hasard dans
   `DEV_SECRET_KEY`, enregistrer. (Ce fichier `.env` reste sur le PC : il
   n'est jamais envoyé sur GitHub.)
4. **Préparer la base et créer son compte d'administration** :
   ```powershell
   cd ora_backend
   ..\.venv\Scripts\python.exe manage.py migrate
   ..\.venv\Scripts\python.exe manage.py createsuperuser
   ```
5. **Lancer le site en local** — deux fenêtres PowerShell :
   - fenêtre A (backend) : dans `ora_backend`,
     `..\.venv\Scripts\python.exe manage.py runserver`
   - fenêtre B (frontend) : dans `frontend_ora`, `npm install` (la
     première fois) puis `npm run dev`

   Ouvrir http://localhost:5173 (le site) ou http://localhost:8000/shams/
   (l'administration). Les mails ne partent pas : ils s'affichent dans la
   fenêtre A.
6. **Avant d'envoyer une modification**, lancer les tests (dans
   `ora_backend`) : `..\.venv\Scripts\python.exe -m pytest -q` — tout doit
   être vert. GitHub les relance de toute façon avant chaque mise en ligne.

La base locale est vide au départ. **Pour travailler avec les vraies
données** (pôles, mentors, demandes…), y charger une sauvegarde — par
exemple la plus récente du Google Drive (§ 6), sans la déchiffrer avant :
```bash
bash deploy/charger_donnees_locales.sh ~/Downloads/ora_db_AAAA-MM-JJ_HHhMM.sql.gz.gpg
```
Le script demande `OUI` puis la phrase secrète de chiffrement, **remplace**
la base locale, la met à niveau et affiche les chiffres. On se connecte
ensuite en local avec ses identifiants du site en ligne. Il refuse de
fonctionner si `.env` ne désigne pas une base de ce PC, ou si les mails
risquent de partir réellement. À refaire quand on veut des données plus
récentes. Ces données sont personnelles : PC protégé par un mot de passe,
aucune copie ailleurs, supprimer ensuite le fichier téléchargé.

---

## 5. Mettre à jour le site

Le site ne se met **jamais** à jour tout seul : une personne valide chaque
mise en ligne.

1. La modification est envoyée sur GitHub (`git push`), par un développeur
   
2. GitHub lance les **vérifications** (2 à 3 minutes) : le serveur démarre,
   les tests automatiques (une trentaine) passent, les pages se construisent.
   - En cas d'échec : mail de GitHub, **rien n'est mis en ligne**. Le détail
     s'affiche en haut de la page du workflow.
3. Un mail « *production is waiting for your review* » arrive.
4. Aller sur https://github.com/oraadminora-gif/ora/actions → cliquer le
   déploiement le plus récent → **Review deployments** → cocher
   `production` → **Approve and deploy**.
5. 1 à 3 minutes plus tard, l'étape passe au vert : le site est à jour.
   Le serveur a fait automatiquement une sauvegarde de la base juste avant.

**Si plusieurs déploiements attendent**, approuver uniquement le plus récent
(il contient tout) : le serveur récupère toujours la dernière version.

**Revenir en arrière** si une mise à jour pose problème : un développeur
annule la modification (`git revert`), la pousse, et on approuve ce nouveau
déploiement.

**Mise à jour manuelle de secours** (si GitHub ne fonctionne pas) :
```powershell
ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/update.sh"
```

---

## 6. Les sauvegardes

### Ce qui se fait tout seul

| Quoi | Quand | Où | Conservation |
|---|---|---|---|
| Sauvegarde complète de la base | Chaque nuit à 2h00 | Serveur : `/var/www/ora/backups/` | 30 jours |
| Sauvegarde avant mise à jour | À chaque déploiement | Même dossier | 30 jours |
| **Copie chiffrée hors du serveur** | Chaque nuit à 2h30 (`deploy/backup_offsite.sh`) | Google Drive de ora.adminora@gmail.com, dossier `ORA_sauvegardes` | 90 jours |
| Copie sur le PC (bonus) | Planificateur de tâches Windows (quand le PC est allumé) | PC : `D:\M1_NEXA\ORA_Site\backups\` | 60 jours |

Les fichiers s'appellent `ora_db_AAAA-MM-JJ_HHhMM.sql.gz` (date et heure).
Sur le Drive, ils finissent par `.gpg` : ils sont **chiffrés**, illisibles
sans la **phrase secrète de chiffrement**. Le Drive contient aussi
`secrets_serveur.env.gpg`, copie chiffrée du fichier de secrets du serveur
(indispensable pour reconstruire un serveur).

> 🔑 **La phrase secrète de chiffrement** est sur le serveur
> (`/root/.ora_backup_passphrase`) et **doit aussi être notée dans
> l'enveloppe** avec le mot de passe root et les codes de secours. Sans
> elle, les copies du Drive sont inutilisables si le serveur disparaît.

En cas d'échec de la copie, un mail `[OPORA ALERTE]` est envoyé et le bilan
mensuel (`maintenance.sh`) le signale.

### Mettre en place la copie Google Drive (une seule fois)

Depuis **n'importe quel PC** autorisé sur le serveur (§ 3 bis) :

1. Se connecter : `ssh root@objectifreussirapprentissage.eu`
2. Installer l'outil d'envoi et créer la phrase secrète :
   ```bash
   apt install -y rclone gnupg
   openssl rand -hex 16 > /root/.ora_backup_passphrase && chmod 600 /root/.ora_backup_passphrase
   cat /root/.ora_backup_passphrase
   ```
   Recopier la phrase affichée (32 caractères) dans l'enveloppe et dans un
   gestionnaire de mots de passe. **Jamais dans GitHub.**
3. Relier le serveur au Google Drive : `rclone config`, puis répondre :
   `n` (nouveau) → nom `gdrive` → type `drive` → *client_id* et
   *client_secret* : Entrée → *scope* : `drive.file` → *service_account_file* :
   Entrée → *advanced config* : `n` → *auto config / web browser* : **`n`**.
   rclone affiche une commande `rclone authorize "drive" "…"`.
4. **Sur le PC** (PowerShell) : `winget install Rclone.Rclone`, fermer et
   rouvrir PowerShell, coller la commande `rclone authorize …`. Le
   navigateur s'ouvre : se connecter avec **ora.adminora@gmail.com** et
   autoriser. Copier le long texte affiché (`{"access_token"…}`) et le coller
   dans le terminal du serveur (*config_token*).
   Puis : *Shared Drive* : `n` → *Keep this remote* : `y` → `q`.
5. Programmer et tester :
   ```bash
   (crontab -l; echo "30 2 * * * bash /var/www/ora/deploy/backup_offsite.sh") | crontab -
   bash /var/www/ora/deploy/backup_offsite.sh && tail -n 1 /var/log/ora/backup.log
   ```
   Doit afficher `Google Drive : OK — N copie(s)…` ; le dossier
   `ORA_sauvegardes` apparaît sur drive.google.com.

**Si l'accès Google expire** (mail d'alerte « accès Google expiré ») :
sur le serveur, `rclone config reconnect gdrive:` puis refaire l'étape 4.

### Récupérer une sauvegarde depuis Google Drive (sur n'importe quel PC)

1. Sur drive.google.com (compte ora.adminora), dossier `ORA_sauvegardes` :
   télécharger le fichier `ora_db_….sql.gz.gpg` voulu.
2. Dans **Git Bash**, dans le dossier de téléchargement :
   ```bash
   gpg --pinentry-mode loopback -d ora_db_AAAA-MM-JJ_HHhMM.sql.gz.gpg > ora_db_AAAA-MM-JJ_HHhMM.sql.gz
   ```
   Taper la phrase secrète de chiffrement. On obtient la sauvegarde normale
   (`.sql.gz`), utilisable comme les autres. Même chose pour
   `secrets_serveur.env.gpg` → `gpg --pinentry-mode loopback -d secrets_serveur.env.gpg > .env`.

### Rapatrier les sauvegardes sur le PC à la main

Si le PC est resté éteint longtemps (facultatif depuis la copie Google Drive) :
```powershell
powershell -ExecutionPolicy Bypass -File deploy\sync_backups_local.ps1
```
Le résultat est noté dans `backups\sync.log`.

> **Recommandé** : copier de temps en temps le dossier `backups\` sur un
> disque externe ou un cloud privé. Ces fichiers contiennent des données
> personnelles : ne jamais les mettre dans un endroit public ou partagé.

### Vérifier qu'une sauvegarde est utilisable (tous les mois)

Dans **Git Bash**, depuis le dossier du projet :
```bash
bash deploy/test_restauration.sh
```
Le script restaure la dernière sauvegarde du dossier `backups\` dans une
base **temporaire** du PostgreSQL du PC, compte les données, puis supprime
cette base. Il ne touche ni au serveur, ni au site, ni à la base de
développement. Il doit finir par « ✓ Test réussi ».

Pour tester une sauvegarde **récupérée du Google Drive** (exercice réussi le
03/12/2026 depuis le second PC) : la déchiffrer dans `backups\` (voir
« Récupérer une sauvegarde depuis Google Drive » ci-dessus), puis
`bash deploy/test_restauration.sh backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz`.
Ensuite, supprimer le fichier téléchargé et le fichier déchiffré.

**Si le script répond `psql: command not found`** : Git Bash ne trouve pas
PostgreSQL. Chercher l'outil avec
`find "/c/Program Files/PostgreSQL" -iname psql.exe`, puis indiquer son
dossier (sans `/psql.exe`), par exemple :
`export PATH="$PATH:/c/Program Files/PostgreSQL/18/bin"`, et relancer.
(« Programmes » dans l'Explorateur = `Program Files` en réalité.) Si rien
n'est trouvé : réinstaller PostgreSQL en cochant *Command Line Tools*.

### Restaurer la base sur le serveur (situation grave uniquement)

À utiliser seulement si les données du site sont perdues ou abîmées. **Tout
ce qui a été saisi après la sauvegarde choisie sera perdu.**

1. Se connecter au serveur : `ssh root@objectifreussirapprentissage.eu`
2. Choisir la sauvegarde : `ls -lt /var/www/ora/backups/ | head`
3. Lancer :
   ```bash
   bash /var/www/ora/deploy/restore_db.sh /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz
   ```
4. Taper `RESTAURER` pour confirmer. Le script fait une copie de sécurité de
   la base actuelle, arrête le site, restaure, met la structure à niveau,
   redémarre et vérifie que le site répond.

**Si la sauvegarde voulue n'est plus sur le serveur** (plus de 30 jours,
ou dossier `backups/` effacé) mais que le serveur fonctionne : la reprendre
du Google Drive **directement depuis le serveur** (rclone et la phrase
secrète y sont déjà) :
```bash
rclone lsf gdrive:ORA_sauvegardes | sort | tail      # choisir le fichier
rclone copy gdrive:ORA_sauvegardes/ora_db_AAAA-MM-JJ_HHhMM.sql.gz.gpg /var/www/ora/backups/
gpg --batch --pinentry-mode loopback --passphrase-file /root/.ora_backup_passphrase \
    -d /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz.gpg > /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz
bash /var/www/ora/deploy/restore_db.sh /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz
```
puis effacer le `.gpg` copié : `rm /var/www/ora/backups/*.gpg`.

**Avant de restaurer en ligne, on peut d'abord vérifier la sauvegarde
sur un PC** : `deploy/charger_donnees_locales.sh` (§ 4 bis) la charge en
local pour voir si elle contient bien ce qu'on cherche.

Si le serveur entier est perdu : en recréer un chez Hetzner et suivre
`deploy/setup_vps.sh` (en-tête du script), avec le fichier de secrets
récupéré du Drive, puis restaurer avec une sauvegarde du Drive (déchiffrée)
ou du PC (la copier d'abord sur le nouveau serveur avec `scp`).
C'est une opération pour un développeur.

---

## 7. La surveillance

### Les alertes du site (mails `[OPORA ALERTE]`)

- Envoyées à **ora.adminora@gmail.com** dès qu'une erreur se produit : page
  en erreur, mail qui ne part pas, tâche de fond qui plante.
- Le mail contient le détail technique : le transmettre tel quel à un
  développeur  pour diagnostic.
- Anti-avalanche : la même erreur n'est envoyée qu'une fois par heure,
  30 alertes maximum par jour.
- Tester que les alertes arrivent :
  ```powershell
  ssh root@objectifreussirapprentissage.eu "cd /var/www/ora/ora_backend && ../.venv/bin/python manage.py sendtestemail --admins"
  ```
- Changer l'adresse destinataire : ajouter `PROD_ADMIN_EMAIL=nouvelle@adresse`
  dans `/var/www/ora/.env` sur le serveur, puis `systemctl restart ora`.

### UptimeRobot (site complètement hors ligne)

- Compte gratuit, moniteur **HTTP(s)** sur
  `https://objectifreussirapprentissage.eu/api/health/`, toutes les 5 minutes.
- Mail « **is down** » si le site ne répond plus, puis « **is up** » quand il
  revient.
- Les boutons « Upgrade » et cadenas sont des options payantes : inutiles ici.
- **Recréer le moniteur** (nouveau compte) : uptimerobot.com → *Register
  for FREE* → *+ New monitor* → type `HTTP(s)`, URL ci-dessus, intervalle
  5 minutes, alerte par e-mail → *Create monitor*. Il doit afficher « Up ».
- Une fausse alerte isolée (down puis up aussitôt) n'est pas inquiétante.

### L'adresse de santé

`https://objectifreussirapprentissage.eu/api/health/` affiche
`{"status":"ok"}` si le serveur **et** la base de données fonctionnent. On
peut l'ouvrir dans un navigateur à tout moment.

---

## 8. L'entretien mensuel (environ 30 minutes)

Le détail des commandes est dans [deploy/ENTRETIEN.md](deploy/ENTRETIEN.md).
En résumé :

1. **Bilan du serveur** (ne modifie rien) :
   ```powershell
   ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh"
   ```
   Il vérifie services, site, disque, sauvegardes, tâches programmées,
   certificat HTTPS, mises à jour. Il doit finir par **« ✓ Tout est en ordre »**.
2. **S'il y a des mises à jour** : relancer avec `--appliquer`. Si un
   redémarrage est demandé, le faire hors des heures d'usage (site coupé 1 à
   2 minutes) :
   ```powershell
   ssh root@objectifreussirapprentissage.eu "reboot"
   ```
   puis attendre 2 minutes et refaire le bilan.
3. **Tester une sauvegarde** : `bash deploy/test_restauration.sh` (§ 6).
4. **Failles dans les bibliothèques du code** : demander à un développeur
   ou à Claude « lance l'audit de sécurité des dépendances ».
5. **Parcourir** les mails `[OPORA ALERTE]` et l'état UptimeRobot du mois.

Comprendre un « ✗ » du bilan :

| Message | Que faire |
|---|---|
| `ora ARRÊTÉ` / site ne répond pas | Voir § 9 « Le site ne répond plus » |
| `disque utilisé à … %` (> 80 %) | Faire appel à un développeur (logs ou sauvegardes à nettoyer) |
| `dernière sauvegarde il y a … h` | La sauvegarde nocturne ne tourne plus : faire appel à un développeur |
| `expire dans … jours` (certificat) | `ssh root@… "certbot renew"` puis refaire le bilan |
| `REDÉMARRAGE nécessaire` | Redémarrer hors heures d'usage (étape 2 ci-dessus) |

---

## 9. Que faire si…

**Le site ne répond plus** (mail UptimeRobot « down »)
1. Ouvrir https://objectifreussirapprentissage.eu/api/health/ pour confirmer.
2. Redémarrer l'application :
   ```powershell
   ssh root@objectifreussirapprentissage.eu "systemctl restart ora nginx"
   ```
3. Si ça ne suffit pas, redémarrer le serveur : `ssh root@… "reboot"`.
4. Si SSH ne répond plus du tout : console Hetzner → le serveur → *Power* →
   *Reset*.
5. Lire les dernières erreurs à transmettre à un développeur :
   ```powershell
   ssh root@objectifreussirapprentissage.eu "journalctl -u ora -n 80 --no-pager"
   ```

**Un mail automatique ne part plus**
1. Chercher un mail `[OPORA ALERTE]` : il donne la cause.
2. Vérifier sur app.brevo.com → *Transactionnel* → *Logs* si le mail y
   apparaît (envoyé, bloqué, quota dépassé).
3. Si rien n'apparaît chez Brevo, le problème est dans le site : transmettre
   l'alerte à un développeur.

**Une mise à jour a cassé quelque chose** : revenir en arrière (§ 5).

**Une personne demande l'accès, la rectification ou la suppression de ses
données (RGPD)** : les demandes arrivent sur ora.adminora@gmail.com. Les
fiches se gèrent depuis les espaces ACP/CN ou l'administration du site
(`/shams/`). Répondre sous un mois.

**Un membre a oublié son mot de passe** : il n'y a pas de réinitialisation
automatique. La page de connexion invite à écrire à ora.adminora@gmail.com.
L'administrateur se connecte à l'administration du site
(https://objectifreussirapprentissage.eu/shams/) → *Utilisateurs* → le
compte → lien « formulaire » sous le mot de passe → saisir un mot de passe
provisoire, puis le communiquer à la personne par un canal sûr (téléphone
plutôt que mail).

---

## 10. Calendrier des échéances

| Quand | Quoi | Qui |
|---|---|---|
| Chaque mois | Entretien (§ 8) | Administrateur |
| Tous les 90 jours | Certificat HTTPS : **automatique** (vérifié par le bilan) | — |
| Chaque année | Renouveler le **nom de domaine** chez le bureau d'enregistrement | Administrateur |
| Chaque année | Mettre à jour PostgreSQL sur le PC | Administrateur |
| Courant 2027 | Préparer le passage à la LTS suivante de Django | Développeur |
| Avant avril 2028 | Fin du support de Django 5.2, Python 3.12, PostgreSQL 16 : migration | Développeur |
| 2029 | Fin du support d'Ubuntu 24.04 : passer à la LTS suivante | Développeur |

### À vérifier une fois (relevé le 30/11/2026)

- [x] Purge automatique du **journal d'audit** (conservation 3 mois) :
  programmée le 1er du mois à 3h15 (vérifié le 30/11/2026 ; contrôlée par
  le bilan mensuel).
- [ ] Renseigner le bureau d'enregistrement du nom de domaine au § 3.
- [ ] Faire une copie du dossier `backups\` sur un second support.

---

## 11. Petit lexique

| Mot | Signification |
|---|---|
| **Serveur** | Ordinateur loué chez Hetzner, allumé en permanence, qui fait tourner le site |
| **SSH** | Connexion sécurisée au serveur depuis PowerShell (`ssh root@…`) |
| **Clé SSH** | Paire de fichiers qui remplace le mot de passe : la partie `.pub` se donne, l'autre jamais |
| **GitHub** | Site qui stocke le code et son historique |
| **Commit / push** | Enregistrer une modification du code / l'envoyer sur GitHub |
| **Déploiement** | Installer la nouvelle version du code sur le serveur |
| **Workflow / Actions** | Les vérifications et le déploiement lancés par GitHub |
| **Base de données** | Là où sont rangées toutes les informations (jeunes, mentors, mentorats…) |
| **Sauvegarde** | Copie complète de la base à un instant donné |
| **Restauration** | Remettre une sauvegarde à la place de la base actuelle |
| **Brevo** | Service qui envoie les mails du site |
| **LTS** | Version maintenue longtemps (plusieurs années) |
| **`.env`** | Fichier qui contient les mots de passe du site ; jamais sur GitHub |
