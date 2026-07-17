import uuid

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from events.models import Event
from teams.models import Membership, Position


class Lineup(models.Model):
    FORMAT_CHOICES = [(5, "5"), (6, "6"), (7, "7"), (9, "9"), (11, "11")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.OneToOneField(Event, on_delete=models.CASCADE, related_name="lineup")
    format = models.PositiveSmallIntegerField(choices=FORMAT_CHOICES)
    # Label like "2-3-1" -- used only to seed slot positions, nothing reads it afterward.
    formation = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Lineup({self.event_id}) {self.format}-a-side {self.formation}"


class LineupSlot(models.Model):
    class Role(models.TextChoices):
        STARTER = "starter", "Starter"
        BENCH = "bench", "Bench"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    lineup = models.ForeignKey(Lineup, on_delete=models.CASCADE, related_name="slots")
    membership = models.ForeignKey(
        Membership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="lineup_slots",
    )
    position = models.ForeignKey(
        Position,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="lineup_slots",
    )
    # Free coordinates on the pitch, 0-1 normalized; formation only seeds these.
    x = models.FloatField(validators=[MinValueValidator(0), MaxValueValidator(1)])
    y = models.FloatField(validators=[MinValueValidator(0), MaxValueValidator(1)])
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STARTER)

    class Meta:
        constraints = [
            # The views check "already placed?" before writing, but only this
            # constraint makes a player-in-two-slots impossible under
            # concurrent edits.
            models.UniqueConstraint(
                fields=["lineup", "membership"],
                condition=models.Q(membership__isnull=False),
                name="unique_membership_per_lineup",
            )
        ]

    def __str__(self):
        return f"Slot({self.id}) {self.role} @ ({self.x:.2f},{self.y:.2f})"
