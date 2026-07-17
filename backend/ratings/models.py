import uuid

from django.db import models

from events.models import Event
from teams.models import Membership, Team


class RatingAttribute(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="rating_attributes")
    name = models.CharField(max_length=60)
    scale_max = models.PositiveSmallIntegerField(default=10)
    sort_order = models.PositiveSmallIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order"]

    def __str__(self):
        return f"{self.name} ({self.team_id})"


class Rating(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    membership = models.ForeignKey(Membership, on_delete=models.CASCADE, related_name="ratings")
    # Null = this row is a single aggregate/match mark, not an attribute score.
    attribute = models.ForeignKey(
        RatingAttribute, on_delete=models.PROTECT, null=True, blank=True, related_name="ratings"
    )
    # Null = standing/overall rating; set = a post-match rating.
    event = models.ForeignKey(
        Event, on_delete=models.CASCADE, null=True, blank=True, related_name="ratings"
    )
    value = models.FloatField()
    rated_by = models.ForeignKey(
        Membership, on_delete=models.SET_NULL, null=True, related_name="ratings_given"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            # The views upsert on exactly this triple; nulls_distinct=False
            # makes the "overall" rows (attribute/event NULL) unique too, so
            # a concurrent double-submit can't leave two truths behind.
            models.UniqueConstraint(
                fields=["membership", "attribute", "event"],
                name="unique_rating_per_subject_attribute_event",
                nulls_distinct=False,
            )
        ]

    def __str__(self):
        return f"Rating({self.membership_id}, attr={self.attribute_id}, event={self.event_id})={self.value}"
