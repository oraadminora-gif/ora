# Entretien du site ORA

Environ 30 minutes par mois. Les commandes se lancent depuis
`PS D:\M1_NEXA\ORA_Site>` (PowerShell) sauf mention « Git Bash ».

## Chaque mois

1. **Bilan du serveur** (ne modifie rien)
   ```powershell
   ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh"
   ```
   Vérifie : services, site en ligne, disque, sauvegardes, certificat HTTPS,
   mises à jour en attente. Tout doit finir par « ✓ Tout est en ordre ».

2. **Mises à jour du système du serveur**
   ```powershell
   ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh --appliquer"
   ```
   Si le bilan demande un redémarrage, le faire hors des heures d'usage :
   `ssh root@objectifreussirapprentissage.eu "reboot"`, puis attendre 1 à 2 minutes
   et vérifier https://objectifreussirapprentissage.eu/api/health/.

3. **Rapatrier et tester les sauvegardes**
   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\sync_backups_local.ps1
   ```
   puis, dans **Git Bash** :
   ```bash
   bash deploy/test_restauration.sh
   ```
   Doit finir par « ✓ Test réussi ».

4. **Failles dans les bibliothèques du projet** : demander à Claude
   « lance l'audit de sécurité des dépendances », ou dans Git Bash :
   ```bash
   .venv/Scripts/python -m pip install -q pip-audit
   .venv/Scripts/python -m pip_audit -r ora_backend/requirements.txt
   cd frontend_ora && npm audit
   ```
   Connu et accepté : `xlsx` (aucun correctif publié ; le site ne fait
   qu'écrire des fichiers Excel, la faille concerne leur lecture).

5. **Surveillance** : UptimeRobot doit être « Up » ; parcourir les mails
   `[OPORA ALERTE]` reçus sur ora.adminora@gmail.com.

## À faire (relevé lors du bilan du 30/11/2026)

- [x] Installer les 63 mises à jour du système + redémarrer le serveur (fait le 30/11/2026)
- [x] Passer Node.js de 18 (plus maintenu) à 22 LTS sur le serveur (fait le 30/11/2026)
- [ ] Mettre à jour PostgreSQL du PC (16.8 → 16.15, comme le serveur)
- [x] Installer les 23 mises à jour du système (fait le 02/12/2026)

## Chaque année

- Mettre à jour PostgreSQL sur le PC de développement (même version
  majeure que le serveur, actuellement 16).
- **Avant avril 2028** : passer à la version LTS suivante de Django
  (fin du support de Django 5.2). Prévoir quelques jours de travail.

## En cas de problème grave

- Site en panne : `ssh root@objectifreussirapprentissage.eu "journalctl -u ora -n 50"`
- Données perdues ou corrompues : `deploy/restore_db.sh` (voir l'en-tête du script).
- Revenir à la version précédente du site : annuler le dernier commit
  (`git revert HEAD`), pousser, approuver le déploiement.


## Journal

- 01/12/2026 : second PC installé (git push OK).
- 02/12/2026 : accès au serveur sans dépendre d'un PC (clés publiées sur
  GitHub, console de secours Hetzner) ; connexion SSH par mot de passe
  désactivée.
- 02/12/2026 : copie chiffrée chaque nuit des sauvegardes et du fichier de
  secrets vers Google Drive (`deploy/backup_offsite.sh`) ; bilan « Tout est
  en ordre ».
- 03/12/2026 : exercice de récupération réussi — sauvegarde téléchargée du
  Google Drive, déchiffrée et restaurée (base temporaire) sur le second PC.
