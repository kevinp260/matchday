from django.db import IntegrityError, transaction
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from events.models import Attendance, Event
from teams.models import Membership, Team
from users.models import User

from .models import Lineup, LineupSlot


def make_user(email):
    return User.objects.create_user(email=email, password="pass12345")


@override_settings(VAPID_PRIVATE_KEY="")
class LineupApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.coach = make_user("coach@example.com")
        cls.player = make_user("player@example.com")
        cls.absentee = make_user("absentee@example.com")
        cls.outsider = make_user("outsider@example.com")
        cls.team = Team.objects.create(name="Matchday FC", created_by=cls.coach)
        cls.coach_membership = Membership.objects.create(
            user=cls.coach, team=cls.team, role=Membership.Role.COACH
        )
        cls.player_membership = Membership.objects.create(
            user=cls.player, team=cls.team, role=Membership.Role.PLAYER
        )
        cls.absentee_membership = Membership.objects.create(
            user=cls.absentee, team=cls.team, role=Membership.Role.PLAYER
        )
        cls.event = Event.objects.create(
            team=cls.team,
            type=Event.Type.MATCH,
            opponent="Rivals",
            start_time=timezone.now(),
            created_by=cls.coach_membership,
        )
        Attendance.objects.create(
            event=cls.event,
            membership=cls.player_membership,
            status=Attendance.Status.ATTENDING,
        )
        Attendance.objects.create(
            event=cls.event,
            membership=cls.coach_membership,
            status=Attendance.Status.ATTENDING,
        )

    def setUp(self):
        self.client.force_authenticate(self.coach)

    def lineup_url(self):
        return f"/api/events/{self.event.id}/lineup/"

    def create_lineup(self, format=5, formation="2-1-1"):
        return self.client.put(
            self.lineup_url(), {"format": format, "formation": formation}, format="json"
        )

    def test_formation_seeds_format_count_slots(self):
        response = self.create_lineup()
        self.assertEqual(response.status_code, 200)
        slots = response.json()["slots"]
        self.assertEqual(len(slots), 5)
        seeded_codes = [s["position"]["code"] for s in slots if s["position"]]
        self.assertIn("GK", seeded_codes)

    def test_formation_must_add_up(self):
        response = self.create_lineup(format=5, formation="4-4-2")
        self.assertEqual(response.status_code, 400)

    def test_only_coach_or_admin_manages_the_lineup(self):
        self.create_lineup()
        slot_id = Lineup.objects.get(event=self.event).slots.first().id
        self.client.force_authenticate(self.player)
        self.assertEqual(self.create_lineup().status_code, 403)
        response = self.client.patch(
            f"/api/slots/{slot_id}/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_outsider_cannot_even_see_the_lineup(self):
        self.create_lineup()
        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get(self.lineup_url()).status_code, 404)

    def test_only_attending_members_can_be_placed(self):
        self.create_lineup()
        slot = Lineup.objects.get(event=self.event).slots.first()
        response = self.client.patch(
            f"/api/slots/{slot.id}/",
            {"membership_id": str(self.absentee_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.patch(
            f"/api/slots/{slot.id}/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

    def test_player_cannot_occupy_two_slots(self):
        self.create_lineup()
        first, second = Lineup.objects.get(event=self.event).slots.all()[:2]
        self.client.patch(
            f"/api/slots/{first.id}/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        response = self.client.patch(
            f"/api/slots/{second.id}/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_bench_rejects_already_placed_players(self):
        self.create_lineup()
        slot = Lineup.objects.get(event=self.event).slots.first()
        self.client.patch(
            f"/api/slots/{slot.id}/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        response = self.client.post(
            f"/api/events/{self.event.id}/lineup/bench/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_bench_accepts_attending_unplaced_players(self):
        self.create_lineup()
        response = self.client.post(
            f"/api/events/{self.event.id}/lineup/bench/",
            {"membership_id": str(self.player_membership.id)},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["role"], "bench")

    def test_duplicate_placement_blocked_at_the_database(self):
        self.create_lineup()
        lineup = Lineup.objects.get(event=self.event)
        LineupSlot.objects.create(
            lineup=lineup, membership=self.player_membership, x=0.5, y=0.5
        )
        with self.assertRaises(IntegrityError), transaction.atomic():
            LineupSlot.objects.create(
                lineup=lineup, membership=self.player_membership, x=0.6, y=0.6
            )
