#!/bin/bash
# ============================================================
#  ORA — Test de restauration d'une sauvegarde (sur votre PC)
#
#  Restaure la dernière sauvegarde rapatriée (dossier backups/) dans une
#  base TEMPORAIRE, vérifie qu'elle est complète, puis la supprime.
#  Ne touche ni au serveur, ni à votre base de développement.
#
#  Depuis la racine du projet (Git Bash) :
#    bash deploy/test_restauration.sh
#  ou pour une sauvegarde précise :
#    bash deploy/test_restauration.sh backups/ora_db_2026-11-30_02h00.sql.gz
# ============================================================
set -euo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$RACINE/ora_backend/.env"
BASE_TEST="ora_restore_test"
FICHIER="${1:-$(ls -1t "$RACINE"/backups/ora_db_*.sql.gz 2>/dev/null | head -1)}"

[ -n "$FICHIER" ] && [ -f "$FICHIER" ] || { echo "✗ Aucune sauvegarde trouvée dans backups/" >&2; exit 1; }

lire() { grep "^$1=" "$ENV_FILE" | cut -d= -f2-; }
export PGUSER="$(lire DEV_DB_USER)" PGPASSWORD="$(lire DEV_DB_PASSWORD)"
export PGHOST="$(lire DEV_DB_HOST)" PGPORT="$(lire DEV_DB_PORT)"
PYTHON="$RACINE/.venv/Scripts/python"; [ -x "$PYTHON" ] || PYTHON="$RACINE/.venv/bin/python"

nettoyer() { psql -q -d postgres -c "DROP DATABASE IF EXISTS $BASE_TEST;" 2>/dev/null || true; }
trap nettoyer EXIT

echo "Sauvegarde testée : $(basename "$FICHIER")"
gzip -t "$FICHIER" && echo "  ✓ archive intègre"

nettoyer
psql -q -d postgres -c "CREATE DATABASE $BASE_TEST;"
# Lignes propres au serveur, ignorées ici (sans effet sur les données) :
#  - \restrict / \unrestrict : inconnus des psql plus anciens que le serveur
#  - OWNER TO ora_user : cet utilisateur n'existe que sur le serveur
gunzip -c "$FICHIER" \
    | grep -v -E '^\\(un)?restrict |OWNER TO ' \
    | psql -q -v ON_ERROR_STOP=1 -d "$BASE_TEST" > /dev/null
echo "  ✓ restauration sans erreur"

cd "$RACINE/ora_backend"
export DEV_DB_NAME="$BASE_TEST"
manquantes=$("$PYTHON" manage.py showmigrations 2>/dev/null | grep -c '\[ \]' || true)
echo "  ✓ structure : $manquantes migration(s) en retard (normal si la sauvegarde est ancienne)"

"$PYTHON" manage.py shell -c "
from core.models import Pole, Animateur, Mentor, YoungRequest, Mentorat
from django.db.models import Max
for M in (Pole, Animateur, Mentor, YoungRequest, Mentorat):
    print(f'    {M.__name__:14} {M.objects.count():6}')
print('    Dernière demande :', YoungRequest.objects.aggregate(d=Max('created_at'))['d'])
" 2>/dev/null

echo "✓ Test réussi : cette sauvegarde peut être restaurée. Base temporaire supprimée."
