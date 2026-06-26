from datetime import datetime, timedelta, timezone as dt_timezone
from unittest.mock import patch

from django.test import TestCase, override_settings

from teams.models import Membership, Team
from users.models import User

from .models import Attendance, Event, ReminderRule
from .services import format_event_time, send_due_reminders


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

    @patch("events.services.notify_users")
    def test_due_reminder_body_uses_local_event_time(self, notify_users):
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
        notify_users.assert_called_once()
        self.assertEqual(notify_users.call_args.kwargs["body"], "Fri 26 Jun, 22:00")
