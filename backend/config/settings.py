"""
Django settings for WorkLex SENA (config project).

Arquitectura de configuración:
- Dominio e IP gobernados exclusivamente desde variables de entorno
  (DOMAIN_NAME, SERVER_IP, ALLOWED_HOSTS, CORS_ALLOWED_ORIGINS, CSRF_TRUSTED_ORIGINS).
- Credenciales sensibles y API keys cargadas desde HashiCorp Vault vía
  config.vault_secrets (con fallback controlado únicamente en desarrollo local
  cuando VAULT_ENABLED=false).
"""

from datetime import timedelta
from pathlib import Path
import os

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

try:
    from dotenv import load_dotenv
    load_dotenv(BASE_DIR.parent / '.env')
    load_dotenv(BASE_DIR / '.env')
    # Solo para desarrollo local sin Vault (gitignored)
    if os.environ.get('VAULT_ENABLED', 'true').strip().lower() in ('0', 'false', 'no'):
        load_dotenv(BASE_DIR.parent / '.env.local', override=True)
        load_dotenv(BASE_DIR / '.env.local', override=True)
except ImportError:
    pass

from .vault_secrets import get_secret, get_secret_source, load_vault_secrets  # noqa: E402


def _env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == '':
        return default
    return raw.strip().lower() in ('1', 'true', 'yes', 'on')


def _parse_csv_env(name: str) -> list[str]:
    raw = os.environ.get(name, '')
    return [item.strip() for item in raw.split(',') if item.strip()]


# Cargar secretos desde HashiCorp Vault (o fallback local si VAULT_ENABLED=false)
load_vault_secrets()

# ── Entorno, Dominio e IP (Fuente Única de Verdad) ────────────────────────────
DEBUG = _env_bool('DEBUG', default=False)
DOMAIN_NAME = os.environ.get('DOMAIN_NAME', '').strip()
SERVER_IP = os.environ.get('SERVER_IP', os.environ.get('PUBLIC_IP', '')).strip()

# Claves criptográficas desde Vault (sin secretos hardcodeados en código fuente)
SECRET_KEY = get_secret(
    'DJANGO_SECRET_KEY',
    required=not DEBUG,
    ephemeral_dev_fallback=True,
)
JWT_SECRET_KEY = get_secret(
    'JWT_SECRET_KEY',
    default=SECRET_KEY,
    required=not DEBUG,
    ephemeral_dev_fallback=True,
)
SUPERADMIN_EMAIL = os.environ.get('SUPERADMIN_EMAIL', 'superadmin@worklex.com').strip().lower()
SUPERADMIN_PASSWORD = get_secret('SUPERADMIN_PASSWORD', default='')

# ── Base de Datos PostgreSQL (worklex_persistencia) ───────────────────────────
DB_HOST = os.environ.get('DB_HOST') or os.environ.get('POSTGRES_HOST') or 'worklex_persistencia'
DB_PORT = os.environ.get('DB_PORT') or os.environ.get('POSTGRES_PORT') or '5432'
DB_NAME = os.environ.get('DB_NAME') or os.environ.get('POSTGRES_DB') or 'postgres'
DB_USER = os.environ.get('DB_USER') or os.environ.get('POSTGRES_USER') or 'postgres'
DB_PASSWORD = get_secret('DB_PASSWORD', 'POSTGRES_PASSWORD', required=not DEBUG, default='')

print(
    f"Conectando a PostgreSQL: {DB_HOST}:{DB_PORT} "
    f"(DB: {DB_NAME}, Usuario: {DB_USER}, SecretSource: {get_secret_source()})"
)

# ── Correo Institucional y APIs HTTPS (Secretos desde Vault o .env sin vacíos) ─
def _mail_int(key: str, default: int) -> int:
    raw = get_secret(key, default='')
    try:
        return int(raw) if raw else default
    except (ValueError, TypeError):
        return default


EMAIL_BACKEND = get_secret('EMAIL_BACKEND', default='django.core.mail.backends.smtp.EmailBackend')
EMAIL_HOST = get_secret('EMAIL_HOST', default='smtp-relay.brevo.com')
EMAIL_PORT = _mail_int('EMAIL_PORT', 2525)
EMAIL_USE_SSL = _env_bool('EMAIL_USE_SSL', default=(EMAIL_PORT == 465))
EMAIL_USE_TLS = _env_bool('EMAIL_USE_TLS', default=(not EMAIL_USE_SSL))
# Django SMTPBackend prohíbe EMAIL_USE_TLS=True y EMAIL_USE_SSL=True simultáneamente
if EMAIL_USE_SSL and EMAIL_USE_TLS:
    EMAIL_USE_TLS = False
EMAIL_HOST_USER = get_secret('EMAIL_HOST_USER', default='sworklex@gmail.com')
EMAIL_HOST_PASSWORD = get_secret('EMAIL_HOST_PASSWORD', 'SMTP_PASSWORD', default='')
DEFAULT_FROM_EMAIL = get_secret('DEFAULT_FROM_EMAIL', default=f'WorkLex SENA <{EMAIL_HOST_USER}>')
EMAIL_TIMEOUT = _mail_int('EMAIL_TIMEOUT', 10)
DEFAULT_REPLY_TO_EMAIL = get_secret('DEFAULT_REPLY_TO_EMAIL', default=EMAIL_HOST_USER)

RESEND_API_KEY = get_secret('RESEND_API_KEY', default='')
RESEND_FROM_EMAIL = get_secret('RESEND_FROM_EMAIL', default='WorkLex SENA <onboarding@resend.dev>')
BREVO_API_KEY = get_secret('BREVO_API_KEY', default='')
BREVO_SENDER_EMAIL = get_secret('BREVO_SENDER_EMAIL', default=EMAIL_HOST_USER)
BREVO_SENDER_NAME = get_secret('BREVO_SENDER_NAME', default='WorkLex SENA')
SENDGRID_API_KEY = get_secret('SENDGRID_API_KEY', default='')
SENDGRID_FROM_EMAIL = get_secret(
    'SENDGRID_FROM_EMAIL',
    default=f'no-reply@{DOMAIN_NAME}' if DOMAIN_NAME else EMAIL_HOST_USER,
)
DEV_RETURN_OTP = _env_bool('DEV_RETURN_OTP', default=False) if DEBUG else False

# ── Hosts, CORS y CSRF gobernados exclusivamente por entorno ──────────────────
_env_allowed_hosts = _parse_csv_env('ALLOWED_HOSTS')
if _env_allowed_hosts:
    ALLOWED_HOSTS = [h for h in _env_allowed_hosts if DEBUG or h != '*']
else:
    ALLOWED_HOSTS = [
        h for h in [DOMAIN_NAME, SERVER_IP, 'worklex_backend', 'worklex_proxy', 'localhost', '127.0.0.1']
        if h
    ]

# Cabeceras de seguridad y proxy reverso (Nginx HTTPS + Docker)
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
USE_X_FORWARDED_HOST = True
USE_X_FORWARDED_PORT = True

_LOCAL_DEV_ORIGINS = [
    'http://localhost',
    'http://127.0.0.1',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
]
CORS_ALLOW_LOCAL_DEV_ORIGINS = _env_bool('CORS_ALLOW_LOCAL_DEV_ORIGINS', default=True)


def _merge_unique_origins(*groups: list[str]) -> list[str]:
    merged: list[str] = []
    seen: set[str] = set()
    for group in groups:
        for origin in group:
            clean = (origin or '').strip().rstrip('/')
            if clean and clean not in seen:
                seen.add(clean)
                merged.append(clean)
    return merged


_domain_origins = [f'https://{DOMAIN_NAME}', f'http://{DOMAIN_NAME}'] if DOMAIN_NAME else []

_env_csrf_origins = _parse_csv_env('CSRF_TRUSTED_ORIGINS')
CSRF_TRUSTED_ORIGINS = _merge_unique_origins(
    _env_csrf_origins,
    _domain_origins,
    _LOCAL_DEV_ORIGINS if (CORS_ALLOW_LOCAL_DEV_ORIGINS or DEBUG) else [],
    ['http://localhost:8000', 'http://127.0.0.1:8000'] if DEBUG else [],
)

_env_cors_origins = _parse_csv_env('CORS_ALLOWED_ORIGINS')
CORS_ALLOWED_ORIGINS = _merge_unique_origins(
    _env_cors_origins,
    _domain_origins,
    _LOCAL_DEV_ORIGINS if (CORS_ALLOW_LOCAL_DEV_ORIGINS or DEBUG) else [],
    ['http://localhost:3000'] if DEBUG else [],
)

CORS_ALLOW_ALL_ORIGINS = _env_bool('CORS_ALLOW_ALL_ORIGINS', default=False) if DEBUG else False

# Permitir exclusivamente los nombres internos de contenedor Docker declarados en ALLOWED_HOSTS
import django.http.request  # noqa: E402
_orig_validate_host = django.http.request.validate_host
_INTERNAL_DOCKER_HOSTS = {'worklex_backend', 'worklex_proxy'}


def _tolerant_validate_host(host, allowed_hosts):
    if not host:
        return False
    clean_host = host.split(':')[0].lower()
    if clean_host in _INTERNAL_DOCKER_HOSTS and clean_host in allowed_hosts:
        return True
    return _orig_validate_host(host, allowed_hosts)


django.http.request.validate_host = _tolerant_validate_host

# ── DRF & SimpleJWT ───────────────────────────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'users.authentication.CustomJWTAuthentication',
    ),
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=int(os.environ.get('JWT_ACCESS_TTL_MINUTES', 60))),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=int(os.environ.get('JWT_REFRESH_TTL_DAYS', 7))),
    'ROTATE_REFRESH_TOKENS': False,
    'BLACKLIST_AFTER_ROTATION': False,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': JWT_SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'user_id',
    'USER_ID_CLAIM': 'user_id',
}

# ── Application definition ────────────────────────────────────────────────────
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'corsheaders',
    'users',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'users.middleware.DatabaseReconnectMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_METHODS = [
    'DELETE',
    'GET',
    'HEAD',
    'OPTIONS',
    'PATCH',
    'POST',
    'PUT',
]
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'cache-control',
    'content-type',
    'dnt',
    'if-none-match',
    'origin',
    'pragma',
    'range',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
]
CORS_EXPOSE_HEADERS = [
    'Accept-Ranges',
    'Content-Length',
    'Content-Range',
    'ETag',
    'X-Image-Optimized',
    'X-Media-Fallback',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# ── Database - Conexión exclusiva a PostgreSQL (worklex_persistencia) ─────────
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': DB_NAME,
        'USER': DB_USER,
        'PASSWORD': DB_PASSWORD,
        'HOST': DB_HOST,
        'PORT': DB_PORT,
        'CONN_MAX_AGE': int(os.environ.get('DB_CONN_MAX_AGE', '60')),
        'CONN_HEALTH_CHECKS': True,
        'OPTIONS': {
            'options': '-c search_path=worklex,public',
            'connect_timeout': 10,
            'keepalives': 1,
            'keepalives_idle': 30,
            'keepalives_interval': 10,
            'keepalives_count': 5,
        },
    }
}

if 'sqlite' in str(DATABASES['default']['ENGINE']).lower():
    raise RuntimeError("[SECURITY ERROR] SQLite está estrictamente prohibido en WorkLex SENA. Debe usarse PostgreSQL.")

# ── Password validation ───────────────────────────────────────────────────────
AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

# ── Internationalization ──────────────────────────────────────────────────────
LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

# ── Static & Media files ──────────────────────────────────────────────────────
STATIC_URL = '/static/'
STATIC_ROOT = Path(os.getenv('STATIC_ROOT') or (BASE_DIR / 'staticfiles'))
STATICFILES_STORAGE = 'whitenoise.storage.CompressedManifestStaticFilesStorage'

STORAGES = {
    'default': {
        'BACKEND': 'django.core.files.storage.FileSystemStorage',
    },
    'staticfiles': {
        'BACKEND': 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}

MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# ── Almacenamiento S3 Compatible (SeaweedFS S3 en Red Interna Docker) ─────────
MINIO_ENDPOINT = os.getenv('MINIO_ENDPOINT') or os.getenv('AWS_S3_ENDPOINT_URL') or 'http://worklex_minio:9000'
S3_ALLOW_ANONYMOUS = _env_bool('S3_ALLOW_ANONYMOUS', default=True)
AWS_ACCESS_KEY_ID = (
    os.getenv('AWS_ACCESS_KEY_ID')
    or os.getenv('MINIO_ROOT_USER')
    or os.getenv('MINIO_ACCESS_KEY')
    or os.getenv('MINIO_USER')
    or 'admin'
)
AWS_SECRET_ACCESS_KEY = get_secret(
    'MINIO_SECRET_KEY',
    'MINIO_ROOT_PASSWORD',
    'AWS_SECRET_ACCESS_KEY',
    'MINIO_PASSWORD',
    required=(not DEBUG and not S3_ALLOW_ANONYMOUS),
    default='',
)
MINIO_ACCESS_KEY = AWS_ACCESS_KEY_ID
MINIO_SECRET_KEY = AWS_SECRET_ACCESS_KEY

MINIO_USE_SSL = _env_bool('MINIO_USE_SSL', default=False)
MINIO_PUBLIC_URL = os.getenv(
    'MINIO_PUBLIC_URL',
    f'https://{DOMAIN_NAME}/minio' if DOMAIN_NAME else '/minio',
)
MINIO_PUBLIC_URL_PREFIX = os.getenv('MINIO_PUBLIC_URL_PREFIX', '/api/media/')

MINIO_DEFAULT_BUCKET = os.getenv('MINIO_DEFAULT_BUCKET', 'worklex-media')
MINIO_BUCKETS = {
    'DEFAULT_MEDIA': MINIO_DEFAULT_BUCKET,
    'DICTIONARY_IMAGES': 'dictionary-images',
    'DICTIONARY_AUDIOS': 'dictionary-audios',
    'DICTIONARY_VIDEOS': 'dictionary-videos',
    'EXAM_AUDIOS': 'exam-audios',
    'EXAM_SUBMISSIONS': 'exam-submissions',
}

# ── Límites y Optimización de Carga Multimedia (Imágenes y Audio) ─────────────
MEDIA_MAX_IMAGE_MB = int(os.getenv('MEDIA_MAX_IMAGE_MB', '8'))
MEDIA_MAX_AUDIO_MB = int(os.getenv('MEDIA_MAX_AUDIO_MB', '15'))
MEDIA_MAX_VIDEO_MB = int(os.getenv('MEDIA_MAX_VIDEO_MB', '100'))
MEDIA_IMAGE_MAX_DIM = int(os.getenv('MEDIA_IMAGE_MAX_DIM', '1600'))
MEDIA_IMAGE_WEBP_QUALITY = int(os.getenv('MEDIA_IMAGE_WEBP_QUALITY', '82'))
MEDIA_CONVERT_TO_WEBP = _env_bool('MEDIA_CONVERT_TO_WEBP', default=True)

# ── ElevenLabs TTS (Backend Only - Secreto desde Vault) ───────────────────────
ELEVENLABS_API_KEY = get_secret('ELEVENLABS_API_KEY', default='')
ELEVENLABS_VOICE_ID = os.getenv('ELEVENLABS_VOICE_ID', '21m00Tcm4TlvDq8ikWAM')
