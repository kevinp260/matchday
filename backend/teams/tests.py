from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from users.models import User

from .models import Membership, Team


def make_user(email):
    return User.objects.create_user(email=email, password="pass12345")


def make_team(owner, name="Matchday FC"):
    """A team plus its owning admin membership, like TeamViewSet.perform_create."""
    team = Team.objects.create(name=name, created_by=owner)
    Membership.objects.create(user=owner, team=team, role=Membership.Role.ADMIN)
    return team


@override_settings(VAPID_PRIVATE_KEY="")
class TeamScopingTests(APITestCase):
    """The multi-tenancy core: nobody outside a team can see or touch it."""

    @classmethod
    def setUpTestData(cls):
        cls.admin = make_user("admin@example.com")
        cls.coach = make_user("coach@example.com")
        cls.player = make_user("player@example.com")
        cls.outsider = make_user("outsider@example.com")
        cls.team = make_team(cls.admin)
        cls.coach_membership = Membership.objects.create(
            user=cls.coach, team=cls.team, role=Membership.Role.COACH
        )
        cls.player_membership = Membership.objects.create(
            user=cls.player, team=cls.team, role=Membership.Role.PLAYER
        )
        make_team(cls.outsider, name="Rivals")

    def test_non_member_gets_404_never_403(self):
        """Acting on a team you're not in must not even confirm it exists."""
        self.client.force_authenticate(self.outsider)
        for url in [
            f"/api/teams/{self.team.id}/",
            f"/api/teams/{self.team.id}/members/",
            f"/api/teams/{self.team.id}/events/",
            f"/api/teams/{self.team.id}/record/",
            f"/api/teams/{self.team.id}/announcements/",
            f"/api/teams/{self.team.id}/rating-attributes/",
        ]:
            self.assertEqual(self.client.get(url).status_code, 404, url)

    def test_anonymous_is_rejected(self):
        self.assertIn(self.client.get(f"/api/teams/{self.team.id}/").status_code, (401, 403))

    def test_team_list_only_shows_my_teams(self):
        self.client.force_authenticate(self.player)
        response = self.client.get("/api/teams/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([t["id"] for t in response.json()], [str(self.team.id)])

    def test_only_coach_or_admin_writes_team(self):
        self.client.force_authenticate(self.player)
        self.assertEqual(
            self.client.patch(
                f"/api/teams/{self.team.id}/", {"name": "Renamed"}, format="json"
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(f"/api/teams/{self.team.id}/regenerate-code/").status_code, 403
        )
        self.client.force_authenticate(self.coach)
        self.assertEqual(
            self.client.patch(
                f"/api/teams/{self.team.id}/", {"name": "Renamed"}, format="json"
            ).status_code,
            200,
        )

    def test_regenerate_code_changes_code(self):
        self.client.force_authenticate(self.admin)
        old_code = self.team.join_code
        response = self.client.post(f"/api/teams/{self.team.id}/regenerate-code/")
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.json()["join_code"], old_code)


@override_settings(VAPID_PRIVATE_KEY="")
class MembershipPermissionTests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = make_user("admin@example.com")
        cls.coach = make_user("coach@example.com")
        cls.player = make_user("player@example.com")
        cls.team = make_team(cls.admin)
        cls.admin_membership = cls.team.memberships.get(user=cls.admin)
        cls.coach_membership = Membership.objects.create(
            user=cls.coach, team=cls.team, role=Membership.Role.COACH
        )
        cls.player_membership = Membership.objects.create(
            user=cls.player, team=cls.team, role=Membership.Role.PLAYER
        )

    def patch_membership(self, membership, payload):
        return self.client.patch(f"/api/members/{membership.id}/", payload, format="json")

    def test_player_updates_own_profile(self):
        self.client.force_authenticate(self.player)
        response = self.patch_membership(
            self.player_membership,
            {"jersey_number": 10, "position_codes": ["ST", "LW"]},
        )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["jersey_number"], 10)
        self.assertEqual([p["code"] for p in body["positions"]], ["ST", "LW"])

    def test_player_cannot_edit_someone_else(self):
        self.client.force_authenticate(self.player)
        response = self.patch_membership(self.coach_membership, {"jersey_number": 2})
        self.assertEqual(response.status_code, 403)

    def test_coach_can_edit_a_players_profile(self):
        self.client.force_authenticate(self.coach)
        response = self.patch_membership(self.player_membership, {"jersey_number": 7})
        self.assertEqual(response.status_code, 200)

    def test_captain_flag_needs_coach_or_admin(self):
        self.client.force_authenticate(self.player)
        response = self.patch_membership(self.player_membership, {"is_captain": True})
        self.assertEqual(response.status_code, 403)

    def test_captain_is_exclusive_per_team(self):
        self.client.force_authenticate(self.admin)
        self.patch_membership(self.player_membership, {"is_captain": True})
        self.patch_membership(self.coach_membership, {"is_captain": True})
        self.player_membership.refresh_from_db()
        self.coach_membership.refresh_from_db()
        self.assertFalse(self.player_membership.is_captain)
        self.assertTrue(self.coach_membership.is_captain)

    def test_role_change_needs_admin(self):
        self.client.force_authenticate(self.coach)
        response = self.patch_membership(self.player_membership, {"role": "coach"})
        self.assertEqual(response.status_code, 403)
        self.client.force_authenticate(self.admin)
        response = self.patch_membership(self.player_membership, {"role": "coach"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["role"], "coach")

    def test_jersey_number_bounds(self):
        self.client.force_authenticate(self.player)
        response = self.patch_membership(self.player_membership, {"jersey_number": 123})
        self.assertEqual(response.status_code, 400)

    def test_unknown_position_code_rejected(self):
        self.client.force_authenticate(self.player)
        response = self.patch_membership(self.player_membership, {"position_codes": ["XX"]})
        self.assertEqual(response.status_code, 400)

    def test_member_can_only_remove_themselves(self):
        self.client.force_authenticate(self.player)
        response = self.client.delete(f"/api/members/{self.coach_membership.id}/")
        self.assertEqual(response.status_code, 403)
        response = self.client.delete(f"/api/members/{self.player_membership.id}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Membership.objects.filter(pk=self.player_membership.pk).exists())

    def test_last_admin_cannot_leave_a_staffed_team(self):
        self.client.force_authenticate(self.admin)
        response = self.client.delete(f"/api/members/{self.admin_membership.id}/")
        self.assertEqual(response.status_code, 400)
        self.assertTrue(Membership.objects.filter(pk=self.admin_membership.pk).exists())

    def test_last_member_leaving_deletes_the_team(self):
        solo = make_user("solo@example.com")
        solo_team = make_team(solo, name="One Man Club")
        solo_membership = solo_team.memberships.get()
        self.client.force_authenticate(solo)
        response = self.client.delete(f"/api/members/{solo_membership.id}/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Team.objects.filter(pk=solo_team.pk).exists())


@override_settings(VAPID_PRIVATE_KEY="")
class JoinCodeTests(APITestCase):
    def setUp(self):
        # Throttle counters live in the cache and would otherwise leak
        # between tests (and from the throttle test into these).
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = make_user("owner@example.com")
        self.team = make_team(self.owner)

    def test_resolve_returns_name_only(self):
        response = self.client.get(f"/api/teams/by-code/{self.team.join_code}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"name": self.team.name})

    def test_resolve_is_case_insensitive(self):
        response = self.client.get(f"/api/teams/by-code/{self.team.join_code.lower()}/")
        self.assertEqual(response.status_code, 200)

    def test_unknown_code_404s(self):
        self.assertEqual(self.client.get("/api/teams/by-code/ZZZZZZ/").status_code, 404)

    def test_join_creates_player_membership_once(self):
        joiner = make_user("joiner@example.com")
        self.client.force_authenticate(joiner)
        response = self.client.post(
            "/api/teams/join-by-code/", {"code": self.team.join_code}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["role"], "player")
        # Joining again must not duplicate or reset the membership.
        self.client.post(
            "/api/teams/join-by-code/", {"code": self.team.join_code}, format="json"
        )
        self.assertEqual(Membership.objects.filter(user=joiner, team=self.team).count(), 1)

    def test_join_requires_auth(self):
        response = self.client.post(
            "/api/teams/join-by-code/", {"code": self.team.join_code}, format="json"
        )
        self.assertIn(response.status_code, (401, 403))

    def test_resolve_is_throttled(self):
        """The configured 30/min scoped rate must actually bite -- it's the
        only thing slowing down join-code guessing."""
        last = None
        for _ in range(31):
            last = self.client.get("/api/teams/by-code/ZZZZZZ/")
        self.assertEqual(last.status_code, 429)
