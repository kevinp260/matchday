"""Hand the push devices over to kvn-notify, then drop Matchday's own table.

Every device registered with the old /api/push/ endpoints keeps working: the
VAPID keys don't change, so the browser subscriptions stay valid and only move
to kvn-notify's table.
"""

from django.db import migrations


def move_devices(apps, schema_editor):
    from kvn_notify.devices import describe_user_agent
    from kvn_notify.models import endpoint_hash

    OldDevice = apps.get_model("notifications", "PushSubscription")
    NewDevice = apps.get_model("kvn_notify", "PushSubscription")
    for old in OldDevice.objects.all().iterator():
        user_agent = (old.user_agent or "")[:512]
        NewDevice.objects.update_or_create(
            endpoint_hash=endpoint_hash(old.endpoint),
            defaults={
                "user_id": old.user_id,
                "endpoint": old.endpoint,
                "p256dh": old.p256dh,
                "auth": old.auth,
                "user_agent": user_agent,
                "device_name": describe_user_agent(user_agent),
                "active": True,
            },
        )


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0001_initial"),
        ("kvn_notify", "0002_pushsubscription_device_name"),
    ]

    operations = [
        migrations.RunPython(move_devices, migrations.RunPython.noop),
        migrations.DeleteModel(name="PushSubscription"),
    ]
