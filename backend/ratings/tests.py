from django.db import IntegrityError, transaction
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from events.models import Event
from teams.models import Membership, Team
from users.models import User

from .models import Rating, RatingAttribute


def make_user(email):
    return User.objects.create_user(email=email, password="pass12345")


@override_settings(VAPID_PRIVATE_KEY="")
class RatingApiTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.coach = make_user("coach@example.com")
        cls.player = make_user("player@example.com")
        cls.teammate = make_user("teammate@example.com")
        cls.team = Team.objects.create(name="Matchday FC", created_by=cls.coach)
        cls.coach_membership = Membership.objects.create(
            user=cls.coach, team=cls.team, role=Membership.Role.COACH
        )
        cls.player_membership = Membership.objects.create(
            user=cls.player, team=cls.team, role=Membership.Role.PLAYER
        )
        cls.teammate_membership = Membership.objects.create(
            user=cls.teammate, team=cls.team, role=Membership.Role.PLAYER
        )
        cls.attribute = RatingAttribute.objects.create(
            team=cls.team, name="Passing", scale_max=10
        )
        cls.match = Event.objects.create(
            team=cls.team,
            type=Event.Type.MATCH,
            opponent="Rivals",
            start_time=timezone.now(),
            created_by=cls.coach_membership,
        )

        other_owner = make_user("other@example.com")
        cls.other_team = Team.objects.create(name="Rivals", created_by=other_owner)
        Membership.objects.create(
            user=other_owner, team=cls.other_team, role=Membership.Role.ADMIN
        )
        cls.other_attribute = RatingAttribute.objects.create(
            team=cls.other_team, name="Foreign", scale_max=10
        )

    def ratings_url(self, membership):
        return f"/api/members/{membership.id}/ratings/"

    def test_only_coach_or_admin_creates_attributes(self):
        url = f"/api/teams/{self.team.id}/rating-attributes/"
        self.client.force_authenticate(self.player)
        self.assertEqual(
            self.client.post(url, {"name": "Shooting"}, format="json").status_code, 403
        )
        self.client.force_authenticate(self.coach)
        self.assertEqual(
            self.client.post(url, {"name": "Shooting"}, format="json").status_code, 201
        )

    def test_attribute_scale_bounds(self):
        url = f"/api/teams/{self.team.id}/rating-attributes/"
        self.client.force_authenticate(self.coach)
        for bad_scale in (0, 1000):
            response = self.client.post(
                url, {"name": "Bad", "scale_max": bad_scale}, format="json"
            )
            self.assertEqual(response.status_code, 400, bad_scale)

    def test_players_cannot_write_ratings(self):
        self.client.force_authenticate(self.player)
        response = self.client.post(
            self.ratings_url(self.player_membership),
            {"attribute": str(self.attribute.id), "value": 8},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_value_must_fit_the_attribute_scale(self):
        self.client.force_authenticate(self.coach)
        for bad_value in (-1, 11):
            response = self.client.post(
                self.ratings_url(self.player_membership),
                {"attribute": str(self.attribute.id), "value": bad_value},
                format="json",
            )
            self.assertEqual(response.status_code, 400, bad_value)
        response = self.client.post(
            self.ratings_url(self.player_membership),
            {"attribute": str(self.attribute.id), "value": 7.5},
            format="json",
        )
        self.assertEqual(response.status_code, 201)

    def test_match_mark_capped_at_ten(self):
        """Rows without an attribute are the single match mark, always /10."""
        self.client.force_authenticate(self.coach)
        url = f"/api/events/{self.match.id}/ratings/bulk/"
        response = self.client.post(
            url,
            {"ratings": [{"membership": str(self.player_membership.id), "value": 11}]},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.post(
            url,
            {"ratings": [{"membership": str(self.player_membership.id), "value": 7.5}]},
            format="json",
        )
        self.assertEqual(response.status_code, 200)

    def test_foreign_attribute_rejected(self):
        self.client.force_authenticate(self.coach)
        response = self.client.post(
            self.ratings_url(self.player_membership),
            {"attribute": str(self.other_attribute.id), "value": 5},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_retired_attribute_rejected(self):
        retired = RatingAttribute.objects.create(
            team=self.team, name="Old", scale_max=10, is_active=False
        )
        self.client.force_authenticate(self.coach)
        response = self.client.post(
            self.ratings_url(self.player_membership),
            {"attribute": str(retired.id), "value": 5},
            format="json",
        )
        self.assertEqual(response.status_code, 400)

    def test_rerating_updates_instead_of_duplicating(self):
        self.client.force_authenticate(self.coach)
        for value in (6, 8):
            self.client.post(
                self.ratings_url(self.player_membership),
                {"attribute": str(self.attribute.id), "value": value},
                format="json",
            )
        ratings = Rating.objects.filter(
            membership=self.player_membership, attribute=self.attribute, event=None
        )
        self.assertEqual(ratings.count(), 1)
        self.assertEqual(ratings.get().value, 8)

    def test_duplicate_rating_blocked_at_the_database(self):
        """The unique constraint must treat NULL attribute/event as equal --
        that pair is exactly the overall-mark row the views upsert on."""
        Rating.objects.create(
            membership=self.player_membership, value=7, rated_by=self.coach_membership
        )
        with self.assertRaises(IntegrityError), transaction.atomic():
            Rating.objects.create(
                membership=self.player_membership, value=8, rated_by=self.coach_membership
            )

    def test_player_reads_own_ratings_but_not_others(self):
        Rating.objects.create(
            membership=self.player_membership,
            attribute=self.attribute,
            value=7,
            rated_by=self.coach_membership,
        )
        self.client.force_authenticate(self.player)
        response = self.client.get(self.ratings_url(self.player_membership))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 1)
        response = self.client.get(self.ratings_url(self.teammate_membership))
        self.assertEqual(response.status_code, 403)

    def test_coach_reads_any_members_ratings(self):
        self.client.force_authenticate(self.coach)
        response = self.client.get(self.ratings_url(self.player_membership))
        self.assertEqual(response.status_code, 200)
