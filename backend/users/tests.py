from django.core.cache import cache, caches
from django.db import connection
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from users.models import User

LOGIN_URL = "/api/auth/browser/v1/auth/login"


class LoginLimitTests(TestCase):
    """allauth allows 5 wrong passwords per email per 5 minutes and 10 per IP per minute."""

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email="player@example.com", password="right-pass-123")

    def login(self, password, email="player@example.com", ip="203.0.113.7"):
        # Like the host nginx: it appends the visitor's address to X-Forwarded-For.
        return APIClient().post(
            LOGIN_URL,
            {"email": email, "password": password},
            format="json",
            HTTP_X_FORWARDED_FOR=ip,
        )

    def test_the_cache_is_shared_not_per_process(self):
        self.assertEqual(caches["default"].__class__.__name__, "DatabaseCache")
        self.assertIn("matchday_cache", connection.introspection.table_names())

    def test_an_email_is_locked_after_five_wrong_passwords(self):
        for _ in range(5):
            self.assertEqual(self.login("wrong").status_code, 400)
        # Even the right password is refused until the window passes.
        response = self.login("right-pass-123")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["errors"][0]["code"], "too_many_login_attempts")
        # Another account is unaffected.
        User.objects.create_user(email="coach@example.com", password="coach-pass-123")
        self.assertEqual(self.login("coach-pass-123", email="coach@example.com").status_code, 200)

    def test_visitors_behind_the_proxy_get_separate_limits(self):
        # Ten failures from one visitor (spread over emails, to stay under the
        # per-email limit) block that visitor's IP...
        for n in range(10):
            self.login("wrong", email=f"guess{n}@example.com", ip="203.0.113.7")
        blocked = self.login("right-pass-123", ip="203.0.113.7")
        self.assertEqual(blocked.json()["errors"][0]["code"], "too_many_login_attempts")
        # ...but not everyone else behind the same nginx.
        self.assertEqual(self.login("right-pass-123", ip="198.51.100.20").status_code, 200)

    def test_a_forged_forwarded_for_entry_is_ignored(self):
        # nginx appends the real address, so only the last entry counts.
        for n in range(10):
            self.login("wrong", email=f"guess{n}@example.com", ip=f"10.0.0.{n}, 203.0.113.7")
        response = self.login("right-pass-123", ip="1.2.3.4, 203.0.113.7")
        self.assertEqual(response.json()["errors"][0]["code"], "too_many_login_attempts")


class AdminLoginLimitTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_superuser(email="admin@example.com", password="admin-pass-123")

    def admin_login(self, password):
        return self.client.post(
            "/admin/login/",
            {"username": "admin@example.com", "password": password, "next": "/admin/"},
            HTTP_X_FORWARDED_FOR="203.0.113.7",
        )

    def test_right_password_still_logs_in(self):
        response = self.admin_login("admin-pass-123")
        self.assertRedirects(response, "/admin/", fetch_redirect_response=False)

    def test_wrong_passwords_are_limited_and_shared_with_the_app_login(self):
        for _ in range(5):
            self.assertContains(self.admin_login("wrong"), "Please enter the correct")
        response = self.admin_login("admin-pass-123")
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Too many failed login attempts")
        # The same email is locked on the app's login too.
        app = APIClient().post(
            LOGIN_URL,
            {"email": "admin@example.com", "password": "admin-pass-123"},
            format="json",
            HTTP_X_FORWARDED_FOR="203.0.113.7",
        )
        self.assertEqual(app.json()["errors"][0]["code"], "too_many_login_attempts")

    @override_settings(ACCOUNT_RATE_LIMITS=False)
    def test_limits_can_be_switched_off(self):
        for _ in range(6):
            self.admin_login("wrong")
        self.assertRedirects(
            self.admin_login("admin-pass-123"), "/admin/", fetch_redirect_response=False
        )
