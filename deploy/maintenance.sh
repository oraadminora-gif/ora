#!/bin/bash
# ============================================================
#  ORA — Entretien mensuel du serveur
#
#  Bilan seul (ne modifie rien) :
#    ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh"
#  Bilan + installation des mises à jour du système :
#    ssh root@objectifreussirapprentissage.eu "bash /var/www/ora/deploy/maintenance.sh --appliquer"
# ============================================================

main() {
    set -uo pipefail
    PROJECT_DIR="/var/www/ora"
    DOMAIN="objectifreussirapprentissage.eu"
    APPLIQUER=false
    [ "${1:-}" = "--appliquer" ] && APPLIQUER=true
    ALERTES=0

    ok()    { echo "  ✓ $*"; }
    alerte(){ echo "  ✗ $*"; ALERTES=$((ALERTES + 1)); }
    titre() { echo; echo "── $* ──"; }

    echo "Entretien ORA — $(date '+%d/%m/%Y %H:%M') — $(hostname)"

    titre "Services"
    for s in ora nginx postgresql fail2ban; do
        if systemctl is-active --quiet "$s"; then ok "$s actif"; else alerte "$s ARRÊTÉ"; fi
    done
    if curl -fsS -o /dev/null "https://$DOMAIN/api/health/"; then ok "site en ligne (/api/health/)"; else alerte "le site ne répond pas"; fi

    titre "Espace disque et mémoire"
    disque=$(df --output=pcent / | tail -1 | tr -dc '0-9')
    if [ "$disque" -lt 80 ]; then ok "disque utilisé à ${disque}%"; else alerte "disque utilisé à ${disque}% (au-delà de 80%)"; fi
    free -h | awk '/^Mem/ {print "  · mémoire : " $3 " utilisés sur " $2}'

    titre "Sauvegardes"
    derniere=$(ls -1t "$PROJECT_DIR"/backups/ora_db_*.sql.gz 2>/dev/null | head -1)
    if [ -z "$derniere" ]; then
        alerte "aucune sauvegarde trouvée"
    else
        age_h=$(( ( $(date +%s) - $(stat -c %Y "$derniere") ) / 3600 ))
        nb=$(ls -1 "$PROJECT_DIR"/backups/ora_db_*.sql.gz | wc -l)
        if [ "$age_h" -le 26 ]; then ok "dernière sauvegarde il y a ${age_h} h ($nb conservées)"; else alerte "dernière sauvegarde il y a ${age_h} h : la sauvegarde nocturne ne tourne plus ?"; fi
        if gzip -t "$derniere" 2>/dev/null; then ok "dernière archive intègre"; else alerte "dernière archive corrompue"; fi
    fi
    crontab -l 2>/dev/null | grep -q backup_db.sh && ok "sauvegarde nocturne programmée" || alerte "sauvegarde nocturne absente du cron"
    temoin="$PROJECT_DIR/backups/.copie_drive_ok"
    if [ -e "$temoin" ]; then
        age_gd=$(( ( $(date +%s) - $(stat -c %Y "$temoin") ) / 3600 ))
        if [ "$age_gd" -le 26 ]; then ok "copie chiffrée sur Google Drive il y a ${age_gd} h"; else alerte "dernière copie sur Google Drive il y a ${age_gd} h (voir /var/log/ora/backup.log)"; fi
    else
        alerte "aucune copie sur Google Drive n'a encore réussi (GUIDE_REPRISE.md § 6)"
    fi
    crontab -l 2>/dev/null | grep -q backup_offsite.sh && ok "copie Google Drive programmée" || alerte "copie Google Drive absente du cron"
    crontab -l 2>/dev/null | grep -q purge_donnees_perimees && ok "purge RGPD mensuelle programmée" || alerte "purge RGPD absente du cron"
    crontab -l 2>/dev/null | grep -q purge_audit_logs && ok "purge du journal d'audit programmée" || alerte "purge du journal d'audit absente du cron"

    titre "Certificat HTTPS"
    fin=$(echo | openssl s_client -servername "$DOMAIN" -connect "$DOMAIN:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
    if [ -n "$fin" ]; then
        jours=$(( ( $(date -d "$fin" +%s) - $(date +%s) ) / 86400 ))
        if [ "$jours" -gt 20 ]; then ok "valide encore $jours jours (renouvellement automatique)"; else alerte "expire dans $jours jours : vérifier certbot renew"; fi
    else
        alerte "impossible de lire le certificat"
    fi

    titre "Sécurité"
    if systemctl is-enabled --quiet unattended-upgrades 2>/dev/null; then ok "mises à jour de sécurité automatiques activées"; else alerte "mises à jour automatiques désactivées"; fi
    bannis=$(fail2ban-client status 2>/dev/null | grep -o 'Jail list:.*' | cut -d: -f2 | tr ',' '\n' | while read -r j; do [ -n "$j" ] && fail2ban-client status "$j" 2>/dev/null | awk -F: '/Currently banned/ {print $2}'; done | awk '{s+=$1} END {print s+0}')
    echo "  · adresses bloquées par fail2ban en ce moment : ${bannis:-0}"
    echo "  · versions : $(lsb_release -ds 2>/dev/null), PostgreSQL $(sudo -u postgres psql -tAc 'show server_version' 2>/dev/null | cut -d' ' -f1), Python $("$PROJECT_DIR/.venv/bin/python" -V 2>&1 | cut -d' ' -f2), Node $(node -v 2>/dev/null)"

    titre "Mises à jour du système"
    apt-get update -qq 2>/dev/null
    nb_maj=$(apt list --upgradable 2>/dev/null | grep -c upgradable)
    echo "  · paquets à mettre à jour : $nb_maj"
    if $APPLIQUER && [ "$nb_maj" -gt 0 ]; then
        echo "  → installation..."
        DEBIAN_FRONTEND=noninteractive apt-get -y -qq -o Dpkg::Options::=--force-confold upgrade > /dev/null && ok "mises à jour installées"
        systemctl restart ora && ok "site redémarré"
    elif [ "$nb_maj" -gt 0 ]; then
        echo "  · pour les installer : relancer avec --appliquer"
    fi
    if [ -f /var/run/reboot-required ]; then
        alerte "un REDÉMARRAGE du serveur est nécessaire (noyau mis à jour) : reboot, à faire hors des heures d'usage"
    fi

    echo
    if [ "$ALERTES" -eq 0 ]; then echo "✓ Tout est en ordre."; else echo "✗ $ALERTES point(s) à regarder ci-dessus."; fi
}

main "$@"
