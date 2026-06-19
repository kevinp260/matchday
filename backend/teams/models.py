import secrets
import uuid

from django.conf import settings
from django.db import models

# Excludes 0/O/1/I/L -- a code that's read aloud or typed on a phone
# shouldn't hinge on telling those apart.
JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def generate_join_code() -> str:
    while True:
        code = "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(6))
        if not Team.objects.filter(join_code=code).exists():
            return code


class Team(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    # No upload pipeline yet -- deferred until something actually needs it.
    crest = models.CharField(max_length=255, blank=True)
    # The one way to add players now: share this, they join as a player,
    # an admin promotes from the roster afterward if needed. Regenerating
    # is the only "revoke" -- there's no separate active/expired state to
    # track once the old code just stops matching anything.
    join_code = models.CharField(max_length=6, unique=True, default=generate_join_code)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="teams_created"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class Membership(models.Model):
    class Role(models.TextChoices):
        PLAYER = "player", "Player"
        COACH = "coach", "Coach"
        ADMIN = "admin", "Admin"

    class Availability(models.TextChoices):
        AVAILABLE = "available", "Available"
        INJURED = "injured", "Injured"
        UNAVAILABLE = "unavailable", "Unavailable"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships"
    )
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="memberships")
    role = models.CharField(max_length=10, choices=Role.choices)
    jersey_number = models.PositiveSmallIntegerField(null=True, blank=True)
    is_captain = models.BooleanField(default=False)
    availability = models.CharField(
        max_length=12, choices=Availability.choices, default=Availability.AVAILABLE
    )
    availability_note = models.CharField(max_length=255, blank=True)
    available_from = models.DateField(null=True, blank=True)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "team")]
        constraints = [
            models.UniqueConstraint(
                fields=["team"],
                condition=models.Q(is_captain=True),
                name="unique_captain_per_team",
            )
        ]

    def __str__(self):
        return f"{self.user_id} @ {self.team_id} ({self.role})"


class Position(models.Model):
    class Group(models.TextChoices):
        GOALKEEPER = "goalkeeper", "Goalkeeper"
        DEFENDER = "defender", "Defender"
        MIDFIELDER = "midfielder", "Midfielder"
        FORWARD = "forward", "Forward"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=8, unique=True)
    name = models.CharField(max_length=40)
    group = models.CharField(max_length=12, choices=Group.choices)
    sort_order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["sort_order"]

    def __str__(self):
        return self.code


class MembershipPosition(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    membership = models.ForeignKey(
        Membership, on_delete=models.CASCADE, related_name="membership_positions"
    )
    position = models.ForeignKey(
        Position, on_delete=models.PROTECT, related_name="membership_positions"
    )
    order = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ["order"]
        unique_together = [("membership", "order"), ("membership", "position")]

    def __str__(self):
        return f"{self.membership_id} -> {self.position_id} (#{self.order})"


# Kept solely because migrations/0001_initial.py serialized this as the
# Invite.token field's default by import path -- Django re-imports it by
# that path whenever the migration graph loads, even though the Invite
# model itself is gone. Do not remove while that migration file exists.
def _generate_invite_token() -> str:
    return secrets.token_urlsafe(24)
