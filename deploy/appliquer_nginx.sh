#!/bin/bash
# ============================================================
#  ORA — Installer la configuration nginx du dépôt sur le serveur
#  (deploy/ora_nginx.conf), avec retour automatique à l'ancienne
#  configuration si quelque chose ne va pas.
#
#  Sur le serveur :  bash /var/www/ora/deploy/appliquer_nginx.sh
#
#  1. garde une copie de la configuration actuelle ;
#  2. installe la nouvelle et la fait vérifier par nginx ;
#  3. contrôle que le site répond (accueil, une page, l'API, www) ;
#  4. au moindre problème : remet l'ancienne configuration.
# ============================================================
set -uo pipefail
DOMAINE="objectifreussirapprentissage.eu"
ACTUELLE=/etc/nginx/sites-available/ora
COPIE="/root/nginx_ora_avant_$(date +%Y-%m-%d_%Hh%M)"
NOUVELLE=/var/www/ora/deploy/ora_nginx.conf

cp "$ACTUELLE" "$COPIE" || { echo "✗ Copie de la configuration actuelle impossible : rien n'est changé."; exit 1; }
echo "→ Configuration actuelle gardée dans $COPIE"

revenir() {
    echo "✗ $1"
    echo "→ Retour à l'ancienne configuration…"
    cp "$COPIE" "$ACTUELLE" && nginx -t 2>/dev/null && systemctl reload nginx \
        && echo "✓ Ancienne configuration remise : le site fonctionne comme avant." \
        || echo "✗ ATTENTION : retour impossible, faire appel à un développeur ($COPIE)."
    exit 1
}

sed "s/objectifreussirapprentissage.eu/$DOMAINE/g" "$NOUVELLE" > "$ACTUELLE"
nginx -t 2>&1 | tail -2 | grep -q "successful" || revenir "nginx refuse la nouvelle configuration."
systemctl reload nginx || revenir "nginx n'a pas pu recharger."
sleep 2

code() { curl -s -o /dev/null -w "%{http_code}" "$1"; }
[ "$(curl -fsS "https://$DOMAINE/api/health/" 2>/dev/null)" = '{"status":"ok"}' ] || revenir "l'API ne répond plus."
[ "$(code "https://$DOMAINE/")" = 200 ] || revenir "la page d'accueil ne répond plus."
[ "$(code "https://$DOMAINE/member/")" = 200 ] || revenir "l'espace membre ne répond plus."
[ "$(code "https://$DOMAINE/shams/login/")" = 200 ] || revenir "l'administration ne répond plus."
[ "$(code "https://www.$DOMAINE/")" = 301 ] || revenir "la redirection de www ne fonctionne pas."
echo "✓ Site, espace membre, administration et API répondent ; www redirige vers $DOMAINE"

# Vérifications du référencement (informatives : n'annulent rien)
if curl -s "https://$DOMAINE/faq" | grep -q "<title>Questions"; then
    echo "✓ Les pages publiques sont servies avec leur texte (ex. /faq)"
else
    echo "⚠ /faq ne renvoie pas encore sa page dédiée : la mise à jour du site a-t-elle été déployée ?"
fi
curl -s "https://$DOMAINE/robots.txt" | grep -q "^Sitemap:" && echo "✓ robots.txt" || echo "⚠ robots.txt absent"
curl -s "https://$DOMAINE/sitemap.xml" | grep -q "<urlset" && echo "✓ sitemap.xml" || echo "⚠ sitemap.xml absent"
echo "✓ Terminé."
