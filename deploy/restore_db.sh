#!/bin/bash
# ============================================================
#  ORA — Restauration de la base depuis une sauvegarde
#
#  À utiliser EN CAS DE PROBLÈME GRAVE uniquement (données perdues ou
#  corrompues). Remplace TOUTE la base actuelle par la sauvegarde choisie.
#
#  Sur le serveur (root) :
#    ls /var/www/ora/backups/                       # choisir la sauvegarde
#    bash /var/www/ora/deploy/restore_db.sh /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz
#
#  Étapes : vérifie l'archive → sauvegarde de sécurité de la base actuelle
#  → arrêt du site → restauration → migrations → redémarrage → vérification.
# ============================================================

main() {
    set -euo pipefail
    PROJECT_DIR="/var/www/ora"
    DB_NAME="ora_db"
    DB_OWNER="ora_user"
    SITE_URL="https://objectifreussirapprentissage.eu"
    FICHIER="${1:-}"

    if [ -z "$FICHIER" ] || [ ! -f "$FICHIER" ]; then
        echo "Usage : bash $0 /var/www/ora/backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz" >&2
        echo "Sauvegardes disponibles :" >&2
        ls -1t "$PROJECT_DIR/backups/" | head -15 >&2
        exit 1
    fi

    echo "→ [1/7] Vérification de l'archive..."
    gzip -t "$FICHIER"
    echo "   OK : $FICHIER ($(du -h "$FICHIER" | cut -f1))"

    echo
    echo "⚠  La base actuelle va être ENTIÈREMENT remplacée par cette sauvegarde."
    echo "   Tout ce qui a été saisi depuis sera perdu (une copie de sécurité"
    echo "   de la base actuelle est faite juste avant)."
    read -r -p "   Tapez RESTAURER pour continuer : " reponse
    if [ "$reponse" != "RESTAURER" ]; then
        echo "Annulé, rien n'a été modifié."
        exit 1
    fi

    echo "→ [2/7] Copie de sécurité de la base actuelle..."
    bash "$PROJECT_DIR/deploy/backup_db.sh"
    echo "   Copie faite : $(ls -1t "$PROJECT_DIR/backups/" | head -1)"

    echo "→ [3/7] Arrêt du site..."
    systemctl stop ora
    trap 'echo; echo "✗ ÉCHEC. Le site est arrêté. Pour revenir en arrière, relancez ce script avec la copie de sécurité ci-dessus, puis : systemctl start ora" >&2' ERR

    echo "→ [4/7] Restauration..."
    sudo -u postgres dropdb --if-exists "$DB_NAME"
    sudo -u postgres createdb -O "$DB_OWNER" "$DB_NAME"
    gunzip -c "$FICHIER" | sudo -u postgres psql -q -v ON_ERROR_STOP=1 -d "$DB_NAME" > /dev/null

    echo "→ [5/7] Mise à niveau de la structure (migrations)..."
    cd "$PROJECT_DIR/ora_backend"
    source "$PROJECT_DIR/.venv/bin/activate"
    python manage.py migrate --noinput

    echo "→ [6/7] Redémarrage du site..."
    systemctl start ora

    echo "→ [7/7] Vérification que le site répond..."
    for i in 1 2 3 4 5 6; do
        if curl -fsS -o /dev/null "$SITE_URL/api/health/"; then
            echo "✓ Restauration terminée — $(date '+%d/%m/%Y %H:%M')"
            exit 0
        fi
        sleep 5
    done
    echo "✗ Le site ne répond pas : voir journalctl -u ora" >&2
    exit 1
}

main "$@"
