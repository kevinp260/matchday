from datetime import datetime, timedelta, timezone as dt_timezone

from django.test import TestCase, override_settings
from django.utils import timezone
from kvn_notify.models import Notification
from rest_framework.test import APITestCase

from teams.models import Membership, Team
from users.models import User

from .models import Attendance, Event, ReminderRule
from .services import format_event_time, generate_recurring_events, send_due_reminders


@override_settings(TIME_ZONE="Europe/Tirane")
class EventReminderTimezoneTests(TestCase):
    def setUp(self):
        ReminderRule.objects.all().delete()
        self.user = User.objects.create_user(email="player@example.com", password="secret123")
        self.team = Team.objects.create(name="Matchday FC", created_by=self.user)
        self.membership = Membership.objects.create(
            user=self.user,
            team=self.team,
            role=Membership.Role.PLAYER,
        )

    def test_format_event_time_uses_local_timezone(self):
        kickoff_utc = datetime(2026, 6, 26, 20, 0, tzinfo=dt_timezone.utc)

        self.assertEqual(format_event_time(kickoff_utc), "Fri 26 Jun, 22:00")

    def test_due_reminder_body_uses_local_event_time(self):
        kickoff_utc = datetime(2026, 6, 26, 20, 0, tzinfo=dt_timezone.utc)
        event = Event.objects.create(
            team=self.team,
            type=Event.Type.MATCH,
            opponent="Late Kickoff FC",
            start_time=kickoff_utc,
            created_by=self.membership,
        )
        Attendance.objects.create(
            event=event,
            membership=self.membership,
            status=Attendance.Status.ATTENDING,
        )
        ReminderRule.objects.create(kind=ReminderRule.Kind.KICKOFF, minutes_before=60)

        sent_count = send_due_reminders(now=kickoff_utc - timedelta(minutes=30))

        self.assertEqual(sent_count, 1)
        notification = Notification.objects.get(user=self.user)
        self.assertEqual(notification.type, "event.reminder")
        self.assertEqual(notification.title, "Reminder: vs Late Kickoff FC in 1h")
        self.assertEqual(notification.body, "Fri 26 Jun, 22:00")

        # A later round does not repeat it.
        self.assertEqual(send_due_reminders(now=kickoff_utc - timedelta(minutes=20)), 0)
        self.assertEqual(Notification.objects.count(), 1)


class EventApiTests(APITestCase):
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

    def events_url(self):
        return f"/api/teams/{self.team.id}/events/"

    def make_match(self, **overrides):
        defaults = {
            "team": self.team,
            "type": Event.Type.MATCH,
            "opponent": "Rivals",
            "start_time": timezone.now() + timedelta(days=1),
            "created_by": self.coach_membership,
        }
        defaults.update(overrides)
        return Event.objects.create(**defaults)

    def test_only_coach_or_admin_creates_events(self):
        payload = {
            "type": "training",
            "start_time": (timezone.now() + timedelta(days=1)).isoformat(),
        }
        self.client.force_authenticate(self.player)
        self.assertEqual(
            self.client.post(self.events_url(), payload, format="json").status_code, 403
        )
        self.client.force_authenticate(self.coach)
        self.assertEqual(
            self.client.post(self.events_url(), payload, format="json").status_code, 201
        )

    def test_matches_cannot_recur(self):
        self.client.force_authenticate(self.coach)
        payload = {
            "type": "match",
            "opponent": "Rivals",
            "start_time": (timezone.now() + timedelta(days=1)).isoformat(),
            "recurrence_rule": {
                "until": (timezone.now() + timedelta(days=30)).date().isoformat()
            },
        }
        self.assertEqual(
            self.client.post(self.events_url(), payload, format="json").status_code, 400
        )

    def test_recurring_training_materializes_weekly_rows(self):
        start = timezone.now() + timedelta(days=1)
        event = Event.objects.create(
            team=self.team,
            type=Event.Type.TRAINING,
            start_time=start,
            created_by=self.coach_membership,
            recurrence_rule={"until": (start + timedelta(days=21)).date().isoformat()},
        )
        created = generate_recurring_events(event)
        self.assertEqual(len(created), 3)
        self.assertEqual(created[0].start_time, start + timedelta(days=7))

    def test_recurrence_is_capped(self):
        start = timezone.now()
        event = Event.objects.create(
            team=self.team,
            type=Event.Type.TRAINING,
            start_time=start,
            created_by=self.coach_membership,
            recurrence_rule={"until": (start + timedelta(days=3650)).date().isoformat()},
        )
        self.assertEqual(len(generate_recurring_events(event)), 52)

    def test_rsvp_upserts_a_single_row(self):
        event = self.make_match()
        url = f"/api/events/{event.id}/attendance/me/"
        self.client.force_authenticate(self.player)
        response = self.client.put(url, {"status": "attending"}, format="json")
        self.assertEqual(response.status_code, 200)
        response = self.client.put(
            url, {"status": "declined", "reason": "injured"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        attendances = Attendance.objects.filter(event=event, membership=self.player_membership)
        self.assertEqual(attendances.count(), 1)
        self.assertEqual(attendances.get().status, Attendance.Status.DECLINED)

    def test_no_rsvp_on_cancelled_events(self):
        event = self.make_match(status=Event.Status.CANCELLED)
        self.client.force_authenticate(self.player)
        response = self.client.put(
            f"/api/events/{event.id}/attendance/me/", {"status": "attending"}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_result_is_coach_only_and_match_only(self):
        match = self.make_match()
        url = f"/api/events/{match.id}/result/"
        payload = {"our_score": 3, "opponent_score": 1}
        self.client.force_authenticate(self.player)
        self.assertEqual(self.client.put(url, payload, format="json").status_code, 403)
        self.client.force_authenticate(self.coach)
        response = self.client.put(url, payload, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["our_score"], 3)

        training = Event.objects.create(
            team=self.team,
            type=Event.Type.TRAINING,
            start_time=timezone.now(),
            created_by=self.coach_membership,
        )
        response = self.client.put(
            f"/api/events/{training.id}/result/", payload, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_cancel_rules(self):
        match = self.make_match()
        url = f"/api/events/{match.id}/cancel/"
        self.client.force_authenticate(self.player)
        self.assertEqual(self.client.post(url).status_code, 403)
        self.client.force_authenticate(self.coach)
        self.assertEqual(self.client.post(url).status_code, 200)
        # Already cancelled -> 400.
        self.assertEqual(self.client.post(url).status_code, 400)
        # Already started -> 400.
        started = self.make_match(start_time=timezone.now() - timedelta(hours=1))
        self.assertEqual(
            self.client.post(f"/api/events/{started.id}/cancel/").status_code, 400
        )

    def test_team_record_math(self):
        past = timezone.now() - timedelta(days=1)
        self.make_match(start_time=past, our_score=3, opponent_score=1)
        self.make_match(start_time=past, our_score=2, opponent_score=2)
        self.make_match(start_time=past, our_score=0, opponent_score=4)
        self.make_match(start_time=past)  # no result yet -- excluded
        self.client.force_authenticate(self.player)
        response = self.client.get(f"/api/teams/{self.team.id}/record/")
        self.assertEqual(response.status_code, 200)
        record = response.json()
        self.assertEqual(record["played"], 3)
        self.assertEqual(record["wins"], 1)
        self.assertEqual(record["draws"], 1)
        self.assertEqual(record["losses"], 1)
        self.assertEqual(record["goals_for"], 5)
        self.assertEqual(record["goals_against"], 7)
        self.assertEqual(sorted(record["form"]), ["D", "L", "W"])
