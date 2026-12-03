#!/bin/bash
# ============================================================
#  ORA — Charger une sauvegarde du site dans la base LOCALE du PC
#
#  Pour voir et tester le site en local avec les vraies données.
#  REMPLACE le contenu de la base de développement du PC (ora_db).
#  Ne touche jamais au serveur ni au site en ligne.
#
#  Depuis la racine du projet (Git Bash) :
#    bash deploy/charger_donnees_locales.sh ~/Downloads/ora_db_AAAA-MM-JJ_HHhMM.sql.gz.gpg
#  (fichier .gpg du Google Drive : la phrase secrète est demandée)
#  ou une sauvegarde déjà déchiffrée :
#    bash deploy/charger_donnees_locales.sh backups/ora_db_AAAA-MM-JJ_HHhMM.sql.gz
#
#  Données personnelles réelles : PC protégé par un mot de passe de session,
#  ne pas copier ailleurs. Les mails restent affichés dans le terminal
#  (ils ne partent jamais en local).
# ============================================================
set -euo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$RACINE/ora_backend/.env"
FICHIER="${1:-}"

[ -n "$FICHIER" ] && [ -f "$FICHIER" ] || {
    echo "✗ Indiquer le fichier de sauvegarde, par exemple :" >&2
    echo "  bash deploy/charger_donnees_locales.sh ~/Downloads/ora_db_2026-12-03_02h00.sql.gz.gpg" >&2
    exit 1
}
[ -f "$ENV_FILE" ] || { echo "✗ $ENV_FILE introuvable (voir GUIDE_REPRISE.md § 4 bis)" >&2; exit 1; }

lire() { { grep "^$1=" "$ENV_FILE" || true; } | cut -d= -f2- | tr -d '\r'; }

# Sécurités : uniquement une base de développement sur ce PC
[ "$(lire ENVIRONMENT)" = "development" ] || { echo "✗ ENVIRONMENT n'est pas « development » dans .env : arrêt." >&2; exit 1; }
case "$(lire DEV_DB_HOST)" in
    localhost|127.0.0.1) ;;
    *) echo "✗ DEV_DB_HOST n'est pas localhost : arrêt (jamais de base distante)." >&2; exit 1 ;;
esac
if lire DEV_EMAIL_BACKEND | grep -qi smtp; then
    echo "✗ DEV_EMAIL_BACKEND envoie de vrais mails : le retirer de .env avant de charger de vraies données." >&2
    exit 1
fi

BASE="$(lire DEV_DB_NAME)"; BASE="${BASE:-ora_db}"
export PGUSER="$(lire DEV_DB_USER)" PGPASSWORD="$(lire DEV_DB_PASSWORD)"
export PGHOST="$(lire DEV_DB_HOST)" PGPORT="$(lire DEV_DB_PORT)"
export PGOPTIONS="-c client_min_messages=warning"
PYTHON="$RACINE/.venv/Scripts/python"; [ -x "$PYTHON" ] || PYTHON="$RACINE/.venv/bin/python"

# psql : le trouve tout seul s'il n'est pas dans le PATH (Windows)
if ! command -v psql >/dev/null; then
    PSQL_EXE=$(find "/c/Program Files/PostgreSQL" -iname psql.exe 2>/dev/null | sort -r | head -1 || true)
    [ -n "$PSQL_EXE" ] || { echo "✗ psql introuvable : installer PostgreSQL avec « Command Line Tools »." >&2; exit 1; }
    export PATH="$PATH:$(dirname "$PSQL_EXE")"
fi

echo "Sauvegarde : $(basename "$FICHIER")"
echo "La base locale « $BASE » de ce PC va être REMPLACÉE par ces données."
echo "(Le serveur et le site en ligne ne sont pas concernés.)"
read -r -p "Taper OUI pour continuer : " reponse
[ "$reponse" = "OUI" ] || { echo "Annulé."; exit 0; }

# Fichier chiffré du Drive : déchiffrement dans un fichier temporaire
TEMP=""
nettoyer() { [ -z "$TEMP" ] || rm -f "$TEMP"; }
trap nettoyer EXIT
if [[ "$FICHIER" == *.gpg ]]; then
    TEMP="$(mktemp)"
    echo "Phrase secrète de chiffrement :"
    gpg --quiet --pinentry-mode loopback -d "$FICHIER" > "$TEMP" \
        || { echo "✗ Déchiffrement impossible (phrase secrète ?)" >&2; exit 1; }
    FICHIER="$TEMP"
fi
gzip -t "$FICHIER" && echo "  ✓ archive intègre"

# Remplacement de la base locale
psql -q -d postgres -c "DROP DATABASE IF EXISTS $BASE WITH (FORCE);"
psql -q -d postgres -c "CREATE DATABASE $BASE;"
# Lignes propres au serveur, ignorées (sans effet sur les données)
gunzip -c "$FICHIER" \
    | grep -v -E '^\\(un)?restrict |OWNER TO ' \
    | psql -q -v ON_ERROR_STOP=1 -d "$BASE" > /dev/null
echo "  ✓ données chargées"

cd "$RACINE/ora_backend"
export DEV_DB_NAME="$BASE"
"$PYTHON" manage.py migrate --no-input > /dev/null
echo "  ✓ structure mise à niveau"

"$PYTHON" manage.py shell --no-imports -c "
from core.models import Pole, Animateur, Mentor, YoungRequest, Mentorat
for M in (Pole, Animateur, Mentor, YoungRequest, Mentorat):
    print(f'    {M.__name__:14} {M.objects.count():6}')
" 2>/dev/null

echo "✓ Terminé. Relancer « manage.py runserver » si besoin, puis se connecter"
echo "  avec ses identifiants du site en ligne (le compte créé en local a été remplacé)."
