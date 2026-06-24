import uuid

from django.conf import settings
from django.db import models


class PushSubscription(models.Model):
    """One browser/device's Web Push endpoint for a user.

    Keyed on `endpoint` (not user) so that a device re-subscribing under a
    different logged-in user -- e.g. shared family tablet -- reassigns the
    row instead of leaving a stale duplicate behind.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="push_subscriptions"
    )
    endpoint = models.URLField(max_length=1000, unique=True)
    p256dh = models.CharField(max_length=255)
    auth = models.CharField(max_length=255)
    user_agent = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"PushSubscription({self.user_id}) {self.endpoint[:40]}"
