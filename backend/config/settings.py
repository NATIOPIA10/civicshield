"""
Django settings for CivicShield project.
"""

from pathlib import Path
from datetime import timedelta
import environ
from django.core.exceptions import ImproperlyConfigured


# =====================================================
# BASE DIRECTORY
# =====================================================

BASE_DIR = Path(__file__).resolve().parent.parent


# =====================================================
# ENVIRONMENT VARIABLES
# =====================================================

env = environ.Env(
    DEBUG=(bool, True),
)

environ.Env.read_env(BASE_DIR / ".env")
DEVELOPMENT_SECRET_KEY = "django-insecure-development-key-change-before-production"
SECRET_KEY = env("SECRET_KEY", default=DEVELOPMENT_SECRET_KEY)
DEBUG = env("DEBUG", default=True)
TRACKING_CODE_SECRET = env("TRACKING_CODE_SECRET", default="").strip()
if not SECRET_KEY:
    raise ImproperlyConfigured("Set SECRET_KEY before starting Django.")
if not DEBUG:
    if not SECRET_KEY or SECRET_KEY in {
        DEVELOPMENT_SECRET_KEY,
        "replace-with-a-long-random-secret-key",
    }:
        raise ImproperlyConfigured(
            "Set a unique SECRET_KEY before running with DEBUG=False."
        )
    if not TRACKING_CODE_SECRET or TRACKING_CODE_SECRET == SECRET_KEY:
        raise ImproperlyConfigured(
            "Set a distinct TRACKING_CODE_SECRET before running with DEBUG=False."
        )
TRACKING_CODE_SECRET = TRACKING_CODE_SECRET or SECRET_KEY
SUPABASE_URL = env("SUPABASE_URL", default="")
SUPABASE_SECRET_KEY = env("SUPABASE_SECRET_KEY", default="")


# =====================================================
# SECURITY SETTINGS
# =====================================================

ALLOWED_HOSTS = env.list(
    "ALLOWED_HOSTS",
    default=["localhost", "127.0.0.1"],
)


# =====================================================
# APPLICATION DEFINITION
# =====================================================

INSTALLED_APPS = [

    # Django built-in apps
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # Third-party apps
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "drf_spectacular",

    # CivicShield apps
    "accounts",
    "organizations",
    "reports",
    "workflow",
    "feedback",
    "dashboard",
    "chatbot",
    "common",
]


# =====================================================
# MIDDLEWARE
# =====================================================

MIDDLEWARE = [

    "django.middleware.security.SecurityMiddleware",

    "django.contrib.sessions.middleware.SessionMiddleware",

    "corsheaders.middleware.CorsMiddleware",

    "django.middleware.common.CommonMiddleware",

    "django.middleware.csrf.CsrfViewMiddleware",

    "django.contrib.auth.middleware.AuthenticationMiddleware",

    "django.contrib.messages.middleware.MessageMiddleware",

    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]


# =====================================================
# URL CONFIGURATION
# =====================================================

ROOT_URLCONF = "config.urls"


# =====================================================
# TEMPLATE CONFIGURATION
# =====================================================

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


# =====================================================
# WSGI / ASGI
# =====================================================

WSGI_APPLICATION = "config.wsgi.application"

ASGI_APPLICATION = "config.asgi.application"


# =====================================================
# DATABASE CONFIGURATION
# =====================================================

DATABASE_URL = env(
    "DATABASE_URL",
    default="",
)

if DATABASE_URL:

    DATABASES = {
        "default": env.db("DATABASE_URL"),
    }

else:

    # Temporary local database for development checks.
    # Configure Supabase PostgreSQL through DATABASE_URL
    # before creating the production database migrations.

    DATABASES = {

        "default": {

            "ENGINE": "django.db.backends.sqlite3",

            "NAME": BASE_DIR / "db.sqlite3",

        }

    }


# =====================================================
# CUSTOM USER MODEL
# =====================================================

AUTH_USER_MODEL = "accounts.User"


# =====================================================
# PASSWORD VALIDATION
# =====================================================

AUTH_PASSWORD_VALIDATORS = [

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "UserAttributeSimilarityValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "MinimumLengthValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "CommonPasswordValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "NumericPasswordValidator"
        ),
    },

]


# =====================================================
# DJANGO REST FRAMEWORK
# =====================================================

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],

    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],

    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
    ],

    "DEFAULT_THROTTLE_RATES": {
        "anon": "10/minute",
    },

    "DEFAULT_SCHEMA_CLASS": (
        "drf_spectacular.openapi.AutoSchema"
    ),
}


# =====================================================
# JWT AUTHENTICATION
# =====================================================

SIMPLE_JWT = {

    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),

    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),

    "ROTATE_REFRESH_TOKENS": True,

    "BLACKLIST_AFTER_ROTATION": True,

    "AUTH_HEADER_TYPES": ("Bearer",),

    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",

}


# =====================================================
# API DOCUMENTATION
# =====================================================

SPECTACULAR_SETTINGS = {

    "TITLE": "CivicShield API",

    "DESCRIPTION": (
        "AI-Assisted Citizen Issue Reporting and "
        "Management System for Dilla City."
    ),

    "VERSION": "0.1.0",

    "SERVE_INCLUDE_SCHEMA": False,

        "ENUM_NAME_OVERRIDES": {
        "PasswordResetRequestStatusEnum": [
            ("pending", "Pending"),
            ("resolved", "Resolved"),
            ("dismissed", "Dismissed"),
        ],
        "ReportStatusEnum": [
            ("submitted", "Submitted"),
            ("under_review", "Under Review"),
            ("incomplete", "Incomplete"),
            ("duplicate", "Duplicate"),
            ("assigned", "Assigned"),
            ("in_progress", "In Progress"),
            ("resolution_submitted", "Resolution Submitted"),
            ("returned", "Returned"),
            ("closed", "Closed"),
        ],
        "WorkerTaskStatusEnum": [
            ("pending", "Pending"),
            ("in_progress", "In progress"),
            ("completed", "Completed"),
        ],
    },

}


# =====================================================
# CORS CONFIGURATION
# =====================================================

CORS_ALLOW_CREDENTIALS = True

CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS",
    default=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
)


# =====================================================
# INTERNATIONALIZATION
# =====================================================

LANGUAGE_CODE = "en-us"

TIME_ZONE = "Africa/Addis_Ababa"

USE_I18N = True

USE_TZ = True


# =====================================================
# STATIC FILES
# =====================================================

STATIC_URL = "static/"


# =====================================================
# MEDIA FILES
# =====================================================

MEDIA_URL = "media/"

MEDIA_ROOT = BASE_DIR / "media"


# =====================================================
# EMAIL CONFIGURATION
# =====================================================

EMAIL_BACKEND = (
    "django.core.mail.backends.console.EmailBackend"
)


# =====================================================
# DEFAULT PRIMARY KEY
# =====================================================

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"