from django.urls import path

from .views import MeView, PasswordClearedNoticeView

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path(
        "password-cleared-notice/",
        PasswordClearedNoticeView.as_view(),
        name="password-cleared-notice",
    ),
]
