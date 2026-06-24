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

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        CANCELLED = "cancelled", "Cancelled"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="events")
    type = models.CharField(max_length=10, choices=Type.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.SCHEDULED)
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

    # Dedup guard for the "still no score?" nudge sent after a match's
    # presumed end -- null until that reminder has fired once for this event.
    score_reminder_sent_at = models.DateTimeField(null=True, blank=True)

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


class ReminderRule(models.Model):
    """An admin-configurable "notify N minutes before kickoff" rule.

    Two independent kinds share this table since they're the same shape
    (a minutes-before threshold, on/off) and the same due/dedup machinery in
    events.services -- they just target different audiences and copy:
    KICKOFF goes to players who've already RSVP'd attending/maybe, RSVP goes
    to players who haven't responded at all yet.

    Seeded once by data migrations from DEFAULT_REMINDER_MINUTES_BEFORE and
    DEFAULT_RSVP_REMINDER_DAYS_BEFORE (see settings/.env); from then on these
    rows are managed entirely through the admin (add/remove/disable),
    independent of those env vars.
    """

    class Kind(models.TextChoices):
        KICKOFF = "kickoff", "Before kickoff"
        RSVP = "rsvp", "RSVP nudge"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.KICKOFF)
    minutes_before = models.PositiveIntegerField()
    enabled = models.BooleanField(default=True)

    class Meta:
        ordering = ["kind", "-minutes_before"]
        unique_together = [("kind", "minutes_before")]

    def __str__(self):
        suffix = "" if self.enabled else " (disabled)"
        if self.minutes_before % 60 == 0:
            span = f"{self.minutes_before // 60}h"
        else:
            span = f"{self.minutes_before}m"
        return f"{self.get_kind_display()}: {span} before{suffix}"


class SentReminder(models.Model):
    """Marks that `rule` has already fired for `event`.

    The unique_together is the dedup guard that makes the periodic reminder
    check safe to re-run after a missed tick, or from more than one Celery
    worker, without notifying anyone twice.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name="sent_reminders")
    rule = models.ForeignKey(
        ReminderRule, on_delete=models.CASCADE, related_name="sent_reminders"
    )
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("event", "rule")]

    def __str__(self):
        return f"{self.event_id} / {self.rule_id}"
