"""
Configuration ORA Backend - Mentorat Jeunes
"""

from pathlib import Path
from datetime import timedelta
from decouple import config, Csv

BASE_DIR = Path(__file__).resolve().parent.parent

# Lit ENVIRONMENT=development|production dans .env
# puis utilise le préfixe DEV_ ou PROD_ pour toutes les variables
_ENV = 'PROD' if config('ENVIRONMENT', default='development').strip().lower().startswith('prod') else 'DEV'

def env(key, default=None, **kwargs):
    return config(f'{_ENV}_{key}', default=default, **kwargs)

SECRET_KEY = env('SECRET_KEY', default='django-insecure-change-in-production-ora-mentorat-2026')

DEBUG = env('DEBUG', default=True, cast=bool)

ALLOWED_HOSTS = env('ALLOWED_HOSTS', default='localhost,127.0.0.1', cast=Csv())

# Applications Django
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    
    # Local
    'core',
    'api',
    
    'django_filters',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'core.audit.AuditContextMiddleware',
]

ROOT_URLCONF = 'ora_backend.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'ora_backend.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': env('DB_NAME', default='ora_db'),
        'USER': env('DB_USER', default='postgres'),
        'PASSWORD': env('DB_PASSWORD', default=''),
        'HOST': env('DB_HOST', default='localhost'),
        'PORT': env('DB_PORT', default='5432'),
    }
}

# Cache partagé (table PostgreSQL) — nécessaire pour que la limitation de
# débit (throttling DRF ci-dessous) compte correctement les requêtes sur
# les 3 workers Gunicorn en production : un cache en mémoire locale
# (LocMemCache, le défaut Django) serait isolé par worker et laisserait
# passer jusqu'à 3× la limite configurée.
# Table créée une fois via : python manage.py createcachetable
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.db.DatabaseCache',
        'LOCATION': 'django_cache_table',
    }
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# Internationalisation
LANGUAGE_CODE = 'fr-fr'
TIME_ZONE = 'Europe/Paris'
USE_I18N = True
USE_TZ = True

# Static files
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ==================== CONFIGURATION CUSTOM ====================

# User model personnalisé
AUTH_USER_MODEL = 'core.User'

# Django REST Framework
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    
    'DEFAULT_PAGINATION_CLASS': 'api.pagination.StandardPagination',
    'PAGE_SIZE': 20,

    # Limitation de débit — protège contre les attaques par requêtes en
    # boucle (brute-force login, spam des formulaires publics, flood).
    # anon/user s'appliquent par défaut à toute l'API ; login/public_write
    # sont des scopes plus stricts posés explicitement sur les vues
    # sensibles (connexion, formulaires publics non authentifiés).
    'DEFAULT_THROTTLE_CLASSES': [
        'rest_framework.throttling.AnonRateThrottle',
        'rest_framework.throttling.UserRateThrottle',
    ],
    'DEFAULT_THROTTLE_RATES': {
        'anon':         '60/minute',
        'user':         '300/minute',
        'login':        '10/minute',
        'public_write': '20/minute',
    },
}

# En production, l'API répond uniquement en JSON : pas de pages HTML
# « Django REST framework » qui exposent les noms et descriptions des
# endpoints à n'importe quel visiteur. En développement, elles restent
# disponibles pour tester l'API dans le navigateur.
if not DEBUG:
    REST_FRAMEWORK['DEFAULT_RENDERER_CLASSES'] = ['rest_framework.renderers.JSONRenderer']

# JWT Configuration
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,
    'UPDATE_LAST_LOGIN': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'AUTH_TOKEN_CLASSES': ('rest_framework_simplejwt.tokens.AccessToken',),
    'TOKEN_TYPE_CLAIM': 'token_type',
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# CORS - Frontend Vite/React
CORS_ALLOWED_ORIGINS = env(
    'CORS_ALLOWED_ORIGINS',
    default='http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173',
    cast=Csv(),
)

CORS_ALLOW_CREDENTIALS = True

# ==================== EMAIL ====================
# Brevo (ex-Sendinblue) SMTP — 300 emails/jour gratuits
# En développement, les mails ne partent jamais : ils s'affichent dans le
# terminal. Pour tester un vrai envoi en local : DEV_EMAIL_BACKEND=
# django.core.mail.backends.smtp.EmailBackend dans .env
EMAIL_BACKEND       = env('EMAIL_BACKEND', default=(
    'django.core.mail.backends.smtp.EmailBackend' if _ENV == 'PROD'
    else 'django.core.mail.backends.console.EmailBackend'
))
EMAIL_HOST          = 'smtp-relay.brevo.com'
EMAIL_PORT          = 587
EMAIL_USE_TLS       = True
EMAIL_HOST_USER     = env('EMAIL_HOST_USER', default='')
EMAIL_HOST_PASSWORD = env('EMAIL_HOST_PASSWORD', default='')

DEFAULT_FROM_EMAIL  = env('DEFAULT_FROM_EMAIL', default='Programme ORA <noreply@ora.fr>')

# URL du frontend (utilisée dans les liens envoyés par email)
FRONTEND_URL = env('FRONTEND_URL', default='http://localhost:5173')

# Délai max (secondes) pour joindre le serveur SMTP : évite qu'un envoi reste bloqué indéfiniment
EMAIL_TIMEOUT = 20

# ==================== LOGS ====================
# Les erreurs de l'application (dont les échecs d'envoi de mail) vont dans la
# console (journalctl -u ora) et, si LOG_FILE est défini, dans ce fichier.
# Prod : PROD_LOG_FILE=/var/log/ora/app.log
LOG_FILE = env('LOG_FILE', default='')

_log_handlers = {
    'console': {'class': 'logging.StreamHandler', 'formatter': 'simple'},
}
if LOG_FILE:
    _log_handlers['file'] = {
        'class': 'logging.handlers.RotatingFileHandler',
        'filename': LOG_FILE,
        'maxBytes': 5 * 1024 * 1024,
        'backupCount': 5,
        'formatter': 'simple',
        'encoding': 'utf-8',
    }

_app_handlers = list(_log_handlers)   # console (+ fichier) : sans les alertes mail

# ── Alertes par mail ──────────────────────────────────────────────
# Toute erreur du site (page en erreur 500, échec d'envoi de mail, tâche
# de fond qui plante...) envoie un mail à ADMINS, en production seulement
# (DEBUG=False), avec un plafond anti-avalanche (core/log_handlers.py).
ADMINS = [('Admin ORA', env('ADMIN_EMAIL', default='ora.adminora@gmail.com'))]
SERVER_EMAIL = DEFAULT_FROM_EMAIL
EMAIL_SUBJECT_PREFIX = '[OPORA ALERTE] '

_log_handlers['mail_admins'] = {
    'class': 'core.log_handlers.ThrottledAdminEmailHandler',
    'level': 'ERROR',
    'filters': ['require_debug_false'],
}

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'filters': {
        'require_debug_false': {'()': 'django.utils.log.RequireDebugFalse'},
    },
    'formatters': {
        'simple': {'format': '{asctime} {levelname} {name} : {message}', 'style': '{'},
    },
    'handlers': _log_handlers,
    'loggers': {
        'api':  {'handlers': _app_handlers + ['mail_admins'], 'level': 'INFO', 'propagate': False},
        'core': {'handlers': _app_handlers + ['mail_admins'], 'level': 'INFO', 'propagate': False},
        # Remplace la config Django par défaut (mail_admins sans plafond)
        'django': {'handlers': _app_handlers, 'level': 'WARNING', 'propagate': False},
        'django.request': {'handlers': _app_handlers + ['mail_admins'], 'level': 'ERROR', 'propagate': False},
        # Erreurs non rattrapées dans les tâches de fond (threads)
        'ora.threads': {'handlers': _app_handlers + ['mail_admins'], 'level': 'ERROR', 'propagate': False},
    },
}