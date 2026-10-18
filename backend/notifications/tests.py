from datetime import timedelta
from io import StringIO

from django.conf import settings
from django.core.management import call_command
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from kvn_notify.models import Delivery, Notification, PushSubscription
from rest_framework.test import APIClient, APITestCase

from events.models import Attendance, Event
from events.services import cancel_event, send_score_entry_reminders
from tactics.models import Lineup
from teams.models import Membership, Team
from users.models import User

SUBSCRIPTION = {
    "endpoint": "https://fcm.googleapis.com/fcm/send/abc123",
    "keys": {
        "p256dh": "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
        "auth": "tBHItJI5svbpez7KI4CCXg",
    },
}


class SenderTests(APITestCase):
    """Each place that used to call notify_users() now queues a kvn-notify notification."""

    @classmethod
    def setUpTestData(cls):
        cls.coach = User.objects.create_user(email="coach@example.com", password="pass12345")
        cls.player = User.objects.create_user(email="player@example.com", password="pass12345")
        cls.team = Team.objects.create(name="Matchday FC", created_by=cls.coach)
        cls.coach_membership = Membership.objects.create(
            user=cls.coach, team=cls.team, role=Membership.Role.COACH
        )
        cls.player_membership = Membership.objects.create(
            user=cls.player, team=cls.team, role=Membership.Role.PLAYER
        )

    def make_match(self, **overrides):
        values = {
            "team": self.team,
            "type": Event.Type.MATCH,
            "opponent": "Rivals",
            "location": "Home ground",
            "start_time": timezone.now() + timedelta(hours=3),
            "created_by": self.coach_membership,
        }
        values.update(overrides)
        return Event.objects.create(**values)

    def test_new_event_tells_teammates_but_not_the_creator(self):
        self.client.force_authenticate(self.coach)
        response = self.client.post(
            f"/api/teams/{self.team.id}/events/",
            {"type": "training", "start_time": (timezone.now() + timedelta(days=1)).isoformat()},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        notification = Notification.objects.get()
        self.assertEqual(notification.user, self.player)
        self.assertEqual(notification.type, "event.created")
        self.assertEqual(notification.title, "New training scheduled")
        self.assertTrue(notification.body.startswith("Training · "))
        self.assertEqual(
            notification.url, f"/teams/{self.team.id}/schedule/{response.data['id']}"
        )
        # Queued for the notify-worker: nothing is sent during the request.
        self.assertFalse(Delivery.objects.exclude(status=Delivery.Status.PENDING).exists())

    def test_announcement(self):
        self.client.force_authenticate(self.coach)
        self.client.post(
            f"/api/teams/{self.team.id}/announcements/", {"body": "Kit day on Friday"}, format="json"
        )
        notification = Notification.objects.get(user=self.player)
        self.assertEqual(notification.type, "announcement.posted")
        self.assertEqual(notification.body, "Kit day on Friday")
        self.assertEqual(notification.url, f"/teams/{self.team.id}")

    def test_cancelling_tells_everyone_who_has_not_declined(self):
        match = self.make_match()
        Attendance.objects.create(
            event=match, membership=self.coach_membership, status=Attendance.Status.DECLINED
        )
        cancel_event(match)
        notification = Notification.objects.get()  # within 24h: everyone but the decline
        self.assertEqual(notification.user, self.player)
        self.assertEqual(notification.type, "event.cancelled")
        self.assertEqual(notification.title, "Cancelled: vs Rivals")
        self.assertIn("Home ground", notification.body)

    def test_result_nudge_goes_to_coaches_once(self):
        self.make_match(start_time=timezone.now() - timedelta(hours=3))
        self.assertEqual(send_score_entry_reminders(), 1)
        self.assertEqual(send_score_entry_reminders(), 0)
        notification = Notification.objects.get()
        self.assertEqual(notification.user, self.coach)
        self.assertEqual(notification.type, "event.result_needed")

    def test_picked_for_the_squad(self):
        match = self.make_match()
        Attendance.objects.create(
            event=match, membership=self.player_membership, status=Attendance.Status.ATTENDING
        )
        Lineup.objects.create(event=match, format=5)
        self.client.force_authenticate(self.coach)
        response = self.client.post(
            f"/api/events/{match.id}/lineup/bench/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        notification = Notification.objects.get(user=self.player)
        self.assertEqual(notification.type, "lineup.selected")
        self.assertEqual(notification.title, "You're in the squad")
        self.assertEqual(notification.url, f"/teams/{self.team.id}/schedule/{match.id}/tactics")

    def test_users_can_switch_a_type_off(self):
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.player)
        client.cookies["csrftoken"] = "a" * 32
        response = client.post(
            "/api/notify/preferences/",
            {"type": "announcement.posted", "channel": "push", "enabled": False},
            format="json",
            HTTP_X_CSRFTOKEN="a" * 32,
        )
        self.assertEqual(response.status_code, 200)

        self.client.force_authenticate(self.coach)
        self.client.post(
            f"/api/teams/{self.team.id}/announcements/", {"body": "Quiet one"}, format="json"
        )
        self.assertFalse(
            Delivery.objects.filter(notification__user=self.player, channel="push").exists()
        )


# No DNS lookups of the push service from tests (kvn-notify checks the endpoint's host).
@override_settings(KVN_NOTIFY={**settings.KVN_NOTIFY, "VALIDATE_PUSH_ENDPOINTS": False})
class DeviceEndpointTests(TestCase):
    """The SPA logs in with allauth's session cookie; kvn-notify's endpoints use the same
    DRF SessionAuthentication, so CSRF is required on changes."""

    def setUp(self):
        self.user = User.objects.create_user(email="player@example.com", password="pass12345")
        self.client = APIClient(enforce_csrf_checks=True)
        self.client.force_login(self.user)
        self.token = "a" * 32
        self.client.cookies["csrftoken"] = self.token

    def test_subscribe_needs_the_csrf_header(self):
        response = self.client.post("/api/notify/subscriptions/", SUBSCRIPTION, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertFalse(PushSubscription.objects.exists())

    def test_subscribe_and_unsubscribe(self):
        response = self.client.post(
            "/api/notify/subscriptions/",
            SUBSCRIPTION,
            format="json",
            HTTP_X_CSRFTOKEN=self.token,
            HTTP_USER_AGENT="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36",
        )
        self.assertEqual(response.status_code, 201)
        device = PushSubscription.objects.get()
        self.assertEqual(device.user, self.user)
        self.assertEqual(device.label, "Chrome on Android")

        response = self.client.delete(
            "/api/notify/subscriptions/",
            {"endpoint": SUBSCRIPTION["endpoint"]},
            format="json",
            HTTP_X_CSRFTOKEN=self.token,
        )
        self.assertEqual(response.status_code, 204)
        self.assertFalse(PushSubscription.objects.exists())

    def test_logged_out_requests_are_refused(self):
        response = APIClient().post("/api/notify/subscriptions/", SUBSCRIPTION, format="json")
        self.assertIn(response.status_code, (401, 403))


class RemindersCommandTests(TestCase):
    def test_once_runs_a_round(self):
        out = StringIO()
        call_command("run_reminders", "--once", stdout=out)
        self.assertEqual(out.getvalue(), "")  # nothing due, nothing to say


class DeviceMigrationTests(TransactionTestCase):
    """notifications.0002 moves devices registered with the old endpoints to kvn-notify."""

    before = [("notifications", "0001_initial"), ("kvn_notify", "0002_pushsubscription_device_name")]
    after = [("notifications", "0002_move_devices_to_kvn_notify")]

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(executor.loader.graph.leaf_nodes())

    def test_existing_devices_keep_working(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.before)
        old_apps = executor.loader.project_state(self.before).apps
        user = old_apps.get_model("users", "User").objects.create(email="old@example.com")
        old_apps.get_model("notifications", "PushSubscription").objects.create(
            user=user,
            endpoint=SUBSCRIPTION["endpoint"],
            p256dh=SUBSCRIPTION["keys"]["p256dh"],
            auth=SUBSCRIPTION["keys"]["auth"],
            user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 "
            "(KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1",
        )

        executor = MigrationExecutor(connection)
        executor.loader.build_graph()
        executor.migrate(self.after)

        new_apps = executor.loader.project_state(self.after).apps
        device = new_apps.get_model("kvn_notify", "PushSubscription").objects.get()
        self.assertEqual(device.user_id, user.pk)
        self.assertEqual(device.endpoint, SUBSCRIPTION["endpoint"])
        self.assertEqual(device.auth, SUBSCRIPTION["keys"]["auth"])
        self.assertEqual(device.device_name, "Safari on iPhone")
        self.assertTrue(device.active)
        self.assertNotIn(
            "notifications_pushsubscription", connection.introspection.table_names()
        )
