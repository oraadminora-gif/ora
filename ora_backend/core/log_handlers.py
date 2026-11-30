"""
Alertes par mail en cas d'erreur, avec un plafond anti-avalanche.

Une même erreur répétée en boucle ne doit pas vider le quota Brevo
(300 mails/jour, partagé avec les mails métier) :
  - une erreur identique n'est envoyée qu'une fois par heure ;
  - au plus MAX_PER_DAY alertes par jour, toutes erreurs confondues.
Le compteur est dans le cache partagé (base de données) pour valoir sur
les 3 workers Gunicorn. Si la base est elle-même en panne, un compteur
en mémoire prend le relais.
"""
import hashlib
import time

from django.utils.log import AdminEmailHandler

SAME_ERROR_EVERY = 3600   # secondes entre deux alertes pour la même erreur
MAX_PER_DAY = 30

_fallback = {}            # clé -> instant d'expiration (si le cache est indisponible)
_fallback_counts = {}     # jour -> nombre d'alertes envoyées


def _fallback_add(key, ttl):
    now = time.time()
    for k in [k for k, exp in _fallback.items() if exp < now]:
        del _fallback[k]
    if key in _fallback:
        return False
    _fallback[key] = now + ttl
    return True


class ThrottledAdminEmailHandler(AdminEmailHandler):

    def _allowed(self, record):
        signature = f"{record.name}|{record.levelno}|{record.getMessage()[:300]}"
        if record.exc_info and record.exc_info[0]:
            signature += f"|{record.exc_info[0].__name__}"
        key = "alert:" + hashlib.sha1(signature.encode('utf-8', 'replace')).hexdigest()
        day_key = "alert:day:" + time.strftime('%Y-%m-%d')

        try:
            from django.core.cache import cache
            if not cache.add(key, 1, SAME_ERROR_EVERY):
                return False
            cache.add(day_key, 0, 86400 + 3600)
            return cache.incr(day_key) <= MAX_PER_DAY
        except Exception:
            # Cache (base de données) indisponible : plafond local au processus
            if not _fallback_add(key, SAME_ERROR_EVERY):
                return False
            count = _fallback_counts.get(day_key, 0) + 1
            _fallback_counts.clear()
            _fallback_counts[day_key] = count
            return count <= MAX_PER_DAY

    def emit(self, record):
        try:
            allowed = self._allowed(record)
        except Exception:
            return
        if allowed:
            super().emit(record)
