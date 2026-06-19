import uuid

from django.db import models

from teams.models import Membership, Team


class Event(models.Model):
    class Type(models.TextChoices):
        MATCH = "match", "Match"
        TRAINING = "training", "Training"

    class HomeAway(models.TextChoices):
        HOME = "home", "Home"
        AWAY = "away", "Away"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="events")
    type = models.CharField(max_length=10, choices=Type.choices)
    title = models.CharField(max_length=150, blank=True)
    start_time = models.DateTimeField()
    end_time = models.DateTimeField(null=True, blank=True)
    # Distinct from kickoff/start -- when the squad should meet up beforehand.
    meet_time = models.DateTimeField(null=True, blank=True)
    location = models.CharField(max_length=255, blank=True)
    notes = models.TextField(blank=True)
    created_by = models.ForeignKey(
        Membership, on_delete=models.SET_NULL, null=True, related_name="events_created"
    )

    # Match-only fields; left blank/null for trainings.
    opponent = models.CharField(max_length=150, blank=True)
    home_away = models.CharField(max_length=4, choices=HomeAway.choices, blank=True)
    our_score = models.PositiveSmallIntegerField(null=True, blank=True)
    opponent_score = models.PositiveSmallIntegerField(null=True, blank=True)

    # {"until": "<ISO date>"} -- a generator materializes individual weekly
    # Event rows from this rather than evaluating an abstract series, so each
    # occurrence has its own attendance.
    recurrence_rule = models.JSONField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["start_time"]

    def __str__(self):
        return f"{self.type}: {self.title or self.opponent or self.id} @ {self.start_time}"


class Attendance(models.Model):
    class Status(models.TextChoices):
        ATTENDING = "attending", "Attending"
        MAYBE = "maybe", "Maybe"
        DECLINED = "declined", "Declined"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="attendances")
    membership = models.ForeignKey(
        Membership, on_delete=models.CASCADE, related_name="attendances"
    )
    status = models.CharField(max_length=10, choices=Status.choices)
    reason = models.CharField(max_length=255, blank=True)
    responded_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [("event", "membership")]

    def __str__(self):
        return f"{self.membership_id} -> {self.event_id}: {self.status}"
