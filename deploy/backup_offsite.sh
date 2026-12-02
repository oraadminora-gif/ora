#!/bin/bash
# ============================================================
#  ORA — Copie chiffrée des sauvegardes vers Google Drive
#  (hors du serveur, sans dépendre d'aucun PC)
#
#  Cron (root) : 30 2 * * * bash /var/www/ora/deploy/backup_offsite.sh
#
#  1. chiffre chaque sauvegarde (gpg, AES256) avec la phrase secrète
#     de /root/.ora_backup_passphrase — Google ne voit que des fichiers
#     illisibles ;
#  2. les envoie dans le dossier ORA_sauvegardes du Google Drive
#     (accès rclone « gdrive ») ;
#     avec une copie chiffrée du fichier de secrets du serveur (.env) ;
#  3. efface sur le Drive les copies de plus de 90 jours.
#  En cas d'échec : mail [OPORA ALERTE] aux administrateurs.
#
#  Mise en place et restauration : GUIDE_REPRISE.md, § 6.
#  Déchiffrer sur un PC (Git Bash) :
#    gpg --pinentry-mode loopback -d ora_db_XXX.sql.gz.gpg > ora_db_XXX.sql.gz
# ============================================================

main() {
    set -uo pipefail
    PROJECT_DIR="/var/www/ora"
    BACKUP_DIR="$PROJECT_DIR/backups"
    CRYPT_DIR="$BACKUP_DIR/chiffrees"
    PASSFILE="/root/.ora_backup_passphrase"
    REMOTE="gdrive:ORA_sauvegardes"
    RETENTION_LOCALE=30      # jours (comme backup_db.sh)
    RETENTION_DISTANTE=90d
    LOG_FILE="/var/log/ora/backup.log"
    TEMOIN="$BACKUP_DIR/.copie_drive_ok"   # date du dernier envoi réussi (lu par maintenance.sh)

    log() { echo "$(date '+%d/%m/%Y %H:%M') — Google Drive : $*" >> "$LOG_FILE"; }

    echec() {
        log "ÉCHEC — $1"
        # Alerte par mail via Django (mêmes destinataires que les autres alertes)
        ( cd "$PROJECT_DIR/ora_backend" && MSG="$1" "$PROJECT_DIR/.venv/bin/python" manage.py shell -c \
            "import os; from django.core.mail import mail_admins; mail_admins('Copie des sauvegardes vers Google Drive en échec', os.environ['MSG'] + '\n\nDétails : /var/log/ora/backup.log sur le serveur.\nProcédure : GUIDE_REPRISE.md, § 6.')" \
        ) >/dev/null 2>&1
        exit 1
    }

    mkdir -p "$(dirname "$LOG_FILE")"
    [ -s "$PASSFILE" ] || echec "phrase de chiffrement absente ($PASSFILE)"
    command -v rclone >/dev/null || echec "rclone n'est pas installé (apt install rclone)"
    command -v gpg    >/dev/null || echec "gpg n'est pas installé (apt install gnupg)"

    mkdir -p "$CRYPT_DIR"
    chmod 700 "$CRYPT_DIR"

    # 1. Chiffrement des sauvegardes pas encore chiffrées
    for f in "$BACKUP_DIR"/ora_db_*.sql.gz; do
        [ -e "$f" ] || continue
        cible="$CRYPT_DIR/$(basename "$f").gpg"
        [ -s "$cible" ] && continue
        if ! gpg --batch --yes --quiet --pinentry-mode loopback \
                 --passphrase-file "$PASSFILE" \
                 --symmetric --cipher-algo AES256 -o "$cible" "$f"; then
            rm -f "$cible"
            echec "chiffrement de $(basename "$f") impossible"
        fi
        touch -r "$f" "$cible"   # garde la date de la sauvegarde (sert au tri des 90 jours)
    done
    find "$CRYPT_DIR" -name 'ora_db_*.sql.gz.gpg' -mtime +$RETENTION_LOCALE -delete

    # Le fichier de secrets du serveur (.env) : indispensable pour reconstruire
    # un serveur. Rechiffré seulement s'il a changé.
    ENV_FILE="$PROJECT_DIR/.env"
    ENV_GPG="$CRYPT_DIR/secrets_serveur.env.gpg"
    if [ -f "$ENV_FILE" ] && [ "$ENV_FILE" -nt "$ENV_GPG" ]; then
        gpg --batch --yes --quiet --pinentry-mode loopback \
            --passphrase-file "$PASSFILE" \
            --symmetric --cipher-algo AES256 -o "$ENV_GPG" "$ENV_FILE" \
            || { rm -f "$ENV_GPG"; echec "chiffrement du fichier de secrets impossible"; }
    fi

    # 2. Envoi (seuls les fichiers nouveaux ou modifiés partent)
    rclone copy "$CRYPT_DIR" "$REMOTE" --include 'ora_db_*.sql.gz.gpg' --include 'secrets_serveur.env.gpg' 2>>"$LOG_FILE" \
        || echec "envoi vers Google Drive impossible (accès Google expiré ? voir GUIDE_REPRISE.md § 6)"

    # 3. Nettoyage des copies de plus de 90 jours sur le Drive
    rclone delete "$REMOTE" --min-age "$RETENTION_DISTANTE" --include 'ora_db_*.sql.gz.gpg' 2>>"$LOG_FILE" \
        || log "nettoyage des anciennes copies impossible (sans gravité)"

    nb=$(rclone lsf "$REMOTE" --include 'ora_db_*.sql.gz.gpg' 2>/dev/null | wc -l)
    touch "$TEMOIN"
    log "OK — $nb copie(s) chiffrée(s) sur le Drive"
}

main "$@"
