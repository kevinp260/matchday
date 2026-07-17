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


def send_push_now(user_ids: Iterable, title: str, body: str, url: str = "/") -> None:
    """Deliver a push to every subscribed device for the given users, inline.

    Silently does nothing for users with no subscription -- not every member
    will have opted in, and that's fine.
    """
    if not settings.VAPID_PRIVATE_KEY:
        return
    payload = {"title": title, "body": body, "url": url}
    for subscription in PushSubscription.objects.filter(user__in=user_ids):
        _send(subscription, payload)


def notify_users(users: Iterable, title: str, body: str, url: str = "/") -> None:
    """Queue a push notification to the given users' subscribed devices.

    Delivery means one blocking HTTP call per device to a third-party push
    service, so it runs on the Celery worker -- a slow push endpoint must
    never stall the request (create event, post announcement...) that
    triggered it. If the broker is unreachable the notification still
    matters more than the latency, so fall back to sending inline.
    """
    if not settings.VAPID_PRIVATE_KEY:
        return
    user_ids = [str(user_id) for user_id in users]
    if not user_ids:
        return
    from .tasks import send_push_task

    try:
        send_push_task.delay(user_ids, title, body, url)
    except Exception:
        logger.warning("Push broker unreachable; sending %d pushes inline", len(user_ids))
        send_push_now(user_ids, title, body, url)
