import os
import sys
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key
from pathlib import Path

# Base directory: the project-level backend folder.
BASE_DIR = Path(__file__).resolve().parent.parent

# Load key/value settings from backend/.env without overriding system environment variables.
ENV_FILE = BASE_DIR / ".env"
if ENV_FILE.exists():
    for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())

def env_list(name, default=""):
    return [value.strip() for value in os.getenv(name, default).split(",") if value.strip()]


# Local manage.py commands retain the development defaults. Deployments require a key.
local_command = Path(sys.argv[0]).name == "manage.py"
DEBUG = os.getenv("DJANGO_DEBUG", str(local_command)).lower() in {"true", "1", "yes", "on"}
SECRET_KEY = os.getenv("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY is required outside development.")
    SECRET_KEY = get_random_secret_key()

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")
SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = SECURE_SSL_REDIRECT = not DEBUG
INGEST_SECRET = os.getenv("INGEST_SECRET", "")

# Django apps and third-party packages enabled for this project.
INSTALLED_APPS = [
    "api",
    "jazzmin",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
]

# Ordered request/response processing middleware stack.
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# Root URL module containing the project's top-level routes.
ROOT_URLCONF = "config.urls"

# HTML template engine and template context configuration.
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# WSGI entry point used to run the Django application server.
WSGI_APPLICATION = "config.wsgi.application"

# Database connection settings; this project stores data in SQLite.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

# Rules Django uses when validating account passwords.
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Default language, server timezone, i18n, and time-aware-datetime behavior.
LANGUAGE_CODE = "mn"
TIME_ZONE = "Asia/Ulaanbaatar"
USE_I18N = True
USE_TZ = True

# URL and directory configuration for static assets such as CSS and JavaScript.
STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]

# Default primary-key field type for Django models.
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Frontend origins allowed to make browser requests to the API.
CORS_ALLOWED_ORIGINS = env_list(
    "DJANGO_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000" if DEBUG else ""
)

# Django REST Framework authentication and authorization defaults.
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticated",
    ),
}

# ChirpStack connection and synchronization settings.
CHIRPSTACK_GRPC_SERVER = os.getenv("CHIRPSTACK_GRPC_SERVER", "localhost:8080")
CHIRPSTACK_GRPC_TLS = os.getenv("CHIRPSTACK_GRPC_TLS", str(not DEBUG)).lower() in {"1", "true", "yes", "on"}
CHIRPSTACK_USERNAME = os.environ.get("CHIRPSTACK_USERNAME", "")
CHIRPSTACK_PASSWORD = os.environ.get("CHIRPSTACK_PASSWORD", "")
CHIRPSTACK_TENANT_ID = os.environ.get("CHIRPSTACK_TENANT_ID", "")
CHIRPSTACK_APPLICATION_ID = os.environ.get("CHIRPSTACK_APPLICATION_ID", "")
# Comma-separated device EUI allowlist loaded from CHIRPSTACK_DEVICE_EUIS.
CHIRPSTACK_DEVICE_EUIS = [
    eui.strip()
    for eui in os.environ.get("CHIRPSTACK_DEVICE_EUIS", "").split(",")
    if eui.strip()
]
# Whether automatic data synchronization is enabled.
CHIRPSTACK_SYNC_ENABLED = os.environ.get("CHIRPSTACK_SYNC_ENABLED", "true").lower() in {
    "1", "true", "yes", "on"
}
# Minimum delay, in seconds, between synchronization runs.
CHIRPSTACK_SYNC_INTERVAL = max(60, int(os.environ.get("CHIRPSTACK_SYNC_INTERVAL", "300")))
# Stream response timeout, in seconds.
CHIRPSTACK_STREAM_TIMEOUT = max(5, int(os.environ.get("CHIRPSTACK_STREAM_TIMEOUT", "10")))
# Whether device data should be discovered automatically.
CHIRPSTACK_DISCOVER_DEVICES = os.environ.get(
    "CHIRPSTACK_DISCOVER_DEVICES", "true"
).lower() in {"1", "true", "yes", "on"}
# Number of synchronization workers, constrained between 1 and 32.
CHIRPSTACK_SYNC_WORKERS = max(1, min(32, int(os.environ.get("CHIRPSTACK_SYNC_WORKERS", "8"))))

# Device is considered offline after this many hours without a report.
DEVICE_OFFLINE_HOURS = max(1, int(os.environ.get("DEVICE_OFFLINE_HOURS", "36")))

# Django Jazzmin admin panel branding and sidebar configuration.
JAZZMIN_SETTINGS = {
    "site_title": "Heat Meter System",
    "site_header": "Heat Meter System",
    "site_brand": "Heat Meter System",
    "site_logo": "img/heat-mark.svg",
    "login_logo": "img/heat-logo.svg",
    "login_logo_dark": "img/heat-logo.svg",
    "site_icon": "img/heat-mark.svg",
    "site_logo_classes": "",
    "welcome_sign": "Heat Meter System",
    "copyright": "Heat Meter System",
    "show_sidebar": True,
    "navigation_expanded": True,
    "show_ui_builder": False,
# Font Awesome icons shown beside admin navigation and model links.
    "icons": {
        "auth": "fas fa-user-shield",
        "auth.group": "fas fa-users",
        "auth.user": "fas fa-user-gear",
        "api.device": "fas fa-gauge-high",
        "api.devicecompany": "fas fa-building",
        "api.gateway": "fas fa-tower-broadcast",
        "api.qrlink": "fas fa-qrcode",
        "api.servicelog": "fas fa-clipboard-list",
        "api.devicereportedinterval": "fas fa-stopwatch",
        "api.meterinstallation": "fas fa-screwdriver-wrench",
        "api.meterinstallationevent": "fas fa-clock-rotate-left",
        "api.meterinstallationphoto": "fas fa-image",
        "api.nonetworkinstallrequest": "fas fa-plug-circle-xmark",
        "api.devicecommand": "fas fa-terminal",
        "api.reading": "fas fa-temperature-half",
        "api.uplink": "fas fa-satellite-dish",
        "api.deviceevent": "fas fa-bolt",
    },
}

# Admin theme colors, navbar style, sidebar style, and theme controls.
JAZZMIN_UI_TWEAKS = {
    "theme": "default",
    "default_theme_mode": "light",
    "navbar": "navbar-light",
    "sidebar": "sidebar-dark-success",
    "accent": "accent-success",
    "brand_colour": False,
    "show_theme_chooser": False,
}

# Project-specific CSS and JavaScript loaded by the admin interface.
JAZZMIN_SETTINGS["custom_css"] = "css/admin-classic-green.css"
JAZZMIN_SETTINGS["custom_js"] = "js/admin-classic-green.js"

# Extra shortcut links shown in the admin navigation.
JAZZMIN_SETTINGS["custom_links"] = {
    "api": [
        {"name": "Дата оруулах", "url": "/admin/api/", "icon": "fas fa-upload"},
    ],
}

