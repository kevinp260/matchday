"""
Django settings for config project.
"""

from pathlib import Path

import environ

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(
    DEBUG=(bool, False),
)
environ.Env.read_env(BASE_DIR / ".env")

SECRET_KEY = env("DJANGO_SECRET_KEY", default="django-insecure-dev-only-change-me")
DEBUG = env("DEBUG")
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

FRONTEND_URL = env("FRONTEND_URL", default="http://localhost:5173")

# Comma-separated list of provider keys to switch on, e.g. "google,apple".
# Flipping this (plus the matching credential env vars) is the only thing
# needed to enable a provider later -- no code change.
SOCIAL_PROVIDERS_ENABLED = env.list("SOCIAL_PROVIDERS_ENABLED", default=[])


# Application definition

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    "rest_framework",
    "allauth",
    "allauth.account",
    "allauth.headless",
    "users",
    "teams",
    "events",
    "tactics",
    "ratings",
    "boards",
    "notifications",
    "kvn_notify",
]

if SOCIAL_PROVIDERS_ENABLED:
    INSTALLED_APPS += ["allauth.socialaccount"]
    if "google" in SOCIAL_PROVIDERS_ENABLED:
        INSTALLED_APPS += ["allauth.socialaccount.providers.google"]
    if "apple" in SOCIAL_PROVIDERS_ENABLED:
        INSTALLED_APPS += ["allauth.socialaccount.providers.apple"]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
]

ROOT_URLCONF = "config.urls"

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

WSGI_APPLICATION = "config.wsgi.application"


# Database
# https://docs.djangoproject.com/en/6.0/ref/settings/#databases

database_url = env("DATABASE_URL", default="")
if database_url:
    default_database = env.db("DATABASE_URL")
else:
    default_database = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB", default="matchday"),
        "USER": env("POSTGRES_USER", default="matchday"),
        "PASSWORD": env("POSTGRES_PASSWORD", default="matchday"),
        "HOST": env("POSTGRES_HOST", default="localhost"),
        "PORT": env("POSTGRES_PORT", default="5432"),
    }

DATABASES = {"default": default_database}

# Shared by every gunicorn worker and container, so allauth's login limits and
# DRF's throttles count each attempt once instead of once per process (the
# default in-memory cache is per process). The table is created by migration
# users.0002; `manage.py createcachetable` recreates it if ever needed.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "matchday_cache",
    }
}

# Requests reach Django through the host nginx, so REMOTE_ADDR is the proxy's
# address and every visitor would share one rate-limit bucket. With one trusted
# proxy, the client IP is the last X-Forwarded-For entry -- the one nginx adds
# itself, which visitors can't forge. (The backend port is bound to 127.0.0.1,
# so nothing else can reach it.) Without the header, REMOTE_ADDR is used.
TRUSTED_PROXY_COUNT = env.int("TRUSTED_PROXY_COUNT", default=1)
ALLAUTH_TRUSTED_PROXY_COUNT = TRUSTED_PROXY_COUNT


# Password validation
# https://docs.djangoproject.com/en/6.0/ref/settings/#auth-password-validators

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]


# Internationalization
# https://docs.djangoproject.com/en/6.0/topics/i18n/

LANGUAGE_CODE = "en-us"
# App-local wall clock used anywhere the backend renders human-facing event
# times (push notifications, admin, reminder schedules). Override per deploy.
TIME_ZONE = env("TIME_ZONE", default="Europe/Tirane")
USE_I18N = True
USE_TZ = True


# Static files (CSS, JavaScript, Images)
# https://docs.djangoproject.com/en/6.0/howto/static-files/

STATIC_URL = "static/"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# Auth

AUTH_USER_MODEL = "users.User"
SITE_ID = 1


# django-allauth / headless
# https://docs.allauth.org/en/latest/

ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "password1*", "password2*"]
ACCOUNT_USER_MODEL_USERNAME_FIELD = None
ACCOUNT_UNIQUE_EMAIL = True
# No transactional email backend wired up yet; tighten to "mandatory" once one is.
ACCOUNT_EMAIL_VERIFICATION = "optional"

if DEBUG:
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

HEADLESS_FRONTEND_URLS = {
    "account_confirm_email": f"{FRONTEND_URL}/account/verify-email/{{key}}",
    "account_reset_password_from_key": f"{FRONTEND_URL}/account/password/reset/{{key}}",
    "socialaccount_login_error": f"{FRONTEND_URL}/account/provider/callback",
}

SOCIALACCOUNT_PROVIDERS = {}
if "google" in SOCIAL_PROVIDERS_ENABLED:
    SOCIALACCOUNT_PROVIDERS["google"] = {
        "APPS": [
            {
                "client_id": env("GOOGLE_CLIENT_ID", default=""),
                "secret": env("GOOGLE_CLIENT_SECRET", default=""),
                "key": "",
            }
        ],
        "SCOPE": ["profile", "email"],
    }
if "apple" in SOCIAL_PROVIDERS_ENABLED:
    SOCIALACCOUNT_PROVIDERS["apple"] = {
        "APPS": [
            {
                "client_id": env("APPLE_CLIENT_ID", default=""),
                "secret": env("APPLE_CLIENT_SECRET", default=""),
                "key": env("APPLE_KEY_ID", default=""),
                "certificate_key": env("APPLE_PRIVATE_KEY", default=""),
            }
        ],
    }

# Without this, a player who already has a password account and then signs
# in with a social provider using the *same* email is left in limbo (a
# "confirm/connect" step we don't have a UI for) instead of just being logged
# in -- allauth treats that combination as a potential account-takeover
# attempt by default. Safe to trust here since the providers we use (Google)
# only ever report an email back to us once they've verified the user owns
# it, so a verified-email match is as good a proof of identity as the
# password reset flow already gives an attacker anyway.
SOCIALACCOUNT_EMAIL_AUTHENTICATION = True
SOCIALACCOUNT_EMAIL_AUTHENTICATION_AUTO_CONNECT = True
# Surfaces a one-time notice (see users.adapter.SocialAccountAdapter and
# users.views.PasswordClearedNoticeView) when the auto-connect above just
# wiped a player's password -- allauth does the wipe silently otherwise.
SOCIALACCOUNT_ADAPTER = "users.adapter.SocialAccountAdapter"


# REST framework

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    # No global user throttle -- the SPA fires bursts of parallel queries per
    # screen and a blanket rate would punish normal use. AnonRateThrottle
    # ignores authenticated requests, so globally it only really covers the
    # public join-code resolver (everything else 401s), and the scoped rates
    # below slow join-code guessing to far below anything that could
    # enumerate the 31^6 code space.
    # Same client-IP rule as allauth (see TRUSTED_PROXY_COUNT above).
    "NUM_PROXIES": TRUSTED_PROXY_COUNT,
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "120/min",
        "join-code-resolve": "30/min",
        "join-code-join": "10/min",
    },
}


# CSRF / sessions -- the SPA is served from a different origin in dev
# (Vite on :5173, proxied) so these need to cover that origin explicitly.

CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS",
    default=["http://localhost:5173", "http://127.0.0.1:5173"],
)
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"

if not DEBUG:
    # TLS terminates at the host nginx, which must set X-Forwarded-Proto for
    # Django to know the original request was https (deploy/nginx does).
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_REFERRER_POLICY = "same-origin"
    SECURE_CONTENT_TYPE_NOSNIFF = True
    # Start at a day so a misconfigured deploy doesn't lock browsers onto
    # https for a year; raise via env once https is known-stable.
    SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=86400)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool(
        "SECURE_HSTS_INCLUDE_SUBDOMAINS", default=False
    )
    # nginx already redirects http->https; flip on only if that ever moves.
    SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=False)


# Push notifications are sent by kvn-notify (https://kevinp260.github.io/kvn-notify/).
# Matchday's notification types are in notifications/notification_types.py.
#
# VAPID keys: generate a pair with `python manage.py notify_vapid_keys`.
# Rotating them invalidates every existing subscription instantly, so don't do
# it casually once there are real subscribers.
VAPID_PUBLIC_KEY = env("VAPID_PUBLIC_KEY", default="")
VAPID_PRIVATE_KEY = env("VAPID_PRIVATE_KEY", default="")
VAPID_CLAIMS_SUB = env("VAPID_CLAIMS_SUB", default="mailto:admin@example.com")

KVN_NOTIFY = {
    "VAPID_PUBLIC_KEY": VAPID_PUBLIC_KEY,
    "VAPID_PRIVATE_KEY": VAPID_PRIVATE_KEY,
    "VAPID_SUBJECT": VAPID_CLAIMS_SUB,
    # Served by the frontend container, so plain URLs rather than Django static files.
    "ICON": "/icons/icon-192.png",
    "BADGE": "/icons/badge-96.png",
    "SITE_URL": FRONTEND_URL,
    # The notify-worker container runs `python manage.py notify_worker`, which
    # sends what's queued every few seconds. No Celery or Redis needed.
    "DISPATCH": "worker",
    # Same login as the rest of the API: DRF SessionAuthentication (allauth's
    # session cookie + CSRF header).
    "AUTH": "drf",
    # kvn-notify 1.0 removes a user's devices when their password changes; keep
    # them, as before the upgrade, so match reminders don't silently stop.
    "REMOVE_DEVICES_ON_PASSWORD_CHANGE": False,
}


# Kept only so migration events.0003 (which seeded the original hour-based
# ReminderRule rows before the minutes_before/kind rework) still replays
# correctly against a brand-new database. Not read anywhere else -- to
# configure reminder timing, edit DEFAULT_REMINDER_MINUTES_BEFORE /
# DEFAULT_RSVP_REMINDER_DAYS_BEFORE below, or just use the Django admin.
DEFAULT_REMINDER_HOURS_BEFORE = env.list(
    "DEFAULT_REMINDER_HOURS_BEFORE", default=["24", "12", "3", "1"]
)

# Event reminders (see events.ReminderRule) -- these only seed the initial
# rows on first `migrate`; after that, add/remove/disable rules from the
# Django admin instead of editing env vars.
#
# KICKOFF rules (sent to players who've already RSVP'd attending/maybe):
DEFAULT_REMINDER_MINUTES_BEFORE = env.list(
    "DEFAULT_REMINDER_MINUTES_BEFORE", default=["1440", "720", "180", "60", "30"]
)
# RSVP rules (sent to players who haven't responded at all yet), in days:
DEFAULT_RSVP_REMINDER_DAYS_BEFORE = env.list(
    "DEFAULT_RSVP_REMINDER_DAYS_BEFORE", default=["3"]
)

# How often the reminders container (`python manage.py run_reminders`) looks
# for due event reminders and missing match results.
REMINDER_CHECK_INTERVAL_MINUTES = env.int("REMINDER_CHECK_INTERVAL_MINUTES", default=5)

# How long after a match's kickoff to nudge the coach/admin if no result has
# been entered yet -- long enough that a normal match has plausibly finished.
SCORE_ENTRY_REMINDER_MINUTES = env.int("SCORE_ENTRY_REMINDER_MINUTES", default=90)
