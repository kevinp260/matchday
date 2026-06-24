import json
import logging
from collections.abc import Iterable

from django.conf import settings
from pywebpush import WebPushException, webpush

from .models import PushSubscription

logger = logging.getLogger(__name__)


def _send(subscription: PushSubscription, payload: dict) -> None:
    try:
        webpush(
            subscription_info={
                "endpoint": subscription.endpoint,
                "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
            },
            data=json.dumps(payload),
            vapid_private_key=settings.VAPID_PRIVATE_KEY,
            vapid_claims={"sub": settings.VAPID_CLAIMS_SUB},
        )
    except WebPushException as exc:
        status_code = exc.response.status_code if exc.response is not None else None
        if status_code in (404, 410):
            # The push service has permanently dropped this endpoint (browser
            # uninstall, permission revoked, subscription rotated) -- the
            # subscription is dead and resubscribing is the only fix, so
            # there's nothing to retry. Prune it rather than failing forever.
            subscription.delete()
        else:
            logger.warning("Push to subscription %s failed: %s", subscription.id, exc)


def notify_users(users: Iterable, title: str, body: str, url: str = "/") -> None:
    """Send a push notification to every subscribed device for the given users.

    Silently does nothing for users with no subscription -- not every member
    will have opted in, and that's fine.
    """
    if not settings.VAPID_PRIVATE_KEY:
        return
    payload = {"title": title, "body": body, "url": url}
    for subscription in PushSubscription.objects.filter(user__in=users):
        _send(subscription, payload)
