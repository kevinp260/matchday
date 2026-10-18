"""Limit wrong passwords on the Django admin login, like the app's login.

The admin's own form calls Django's authenticate() directly, which has no limit.
This form goes through allauth's adapter instead, so the admin shares allauth's
default "login_failed" limits: 10 failures a minute per IP, and 5 per 5 minutes
per email address. A lockout from either login applies
to both.
"""

from allauth.account.adapter import get_adapter
from django import forms
from django.contrib.admin.forms import AdminAuthenticationForm
from django.core.exceptions import ValidationError

TOO_MANY_ATTEMPTS = "Too many failed login attempts. Wait a few minutes and try again."


class RateLimitedAdminAuthenticationForm(AdminAuthenticationForm):
    def clean(self):
        email = self.cleaned_data.get("username")
        password = self.cleaned_data.get("password")
        if email is not None and password:
            try:
                self.user_cache = get_adapter(self.request).authenticate(
                    self.request, email=email, password=password
                )
            except ValidationError as exc:
                if getattr(exc, "code", None) == "too_many_login_attempts":
                    raise forms.ValidationError(TOO_MANY_ATTEMPTS, code="too_many_login_attempts")
                raise
            if self.user_cache is None:
                raise self.get_invalid_login_error()
            self.confirm_login_allowed(self.user_cache)
        return self.cleaned_data
