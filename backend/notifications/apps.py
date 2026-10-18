from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    """Matchday's notification types (notification_types.py). Sending, devices,
    retries and preferences are handled by kvn-notify."""

    name = "notifications"
