from django.contrib import admin
from django.urls import include, path

from users.admin_login import RateLimitedAdminAuthenticationForm

# Wrong admin passwords count towards the same limits as the app's login.
admin.site.login_form = RateLimitedAdminAuthenticationForm

urlpatterns = [
    path("admin/", admin.site.urls),
    # JSON API, consumed by the SPA / future mobile app.
    path("api/auth/", include("allauth.headless.urls")),
    path("api/", include("teams.urls")),
    path("api/", include("users.urls")),
    path("api/", include("events.urls")),
    path("api/", include("tactics.urls")),
    path("api/", include("ratings.urls")),
    path("api/", include("boards.urls")),
    # kvn-notify: device subscriptions, test push and per-type preferences.
    path("api/notify/", include("kvn_notify.urls")),
    # Classic allauth views -- only used for the OAuth browser-redirect
    # dance once a social provider is enabled, not part of the JSON API.
    path("accounts/", include("allauth.urls")),
]
