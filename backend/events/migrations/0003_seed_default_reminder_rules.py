from django.conf import settings
from django.db import migrations


def seed_default_reminder_rules(apps, schema_editor):
    ReminderRule = apps.get_model("events", "ReminderRule")
    for hours in settings.DEFAULT_REMINDER_HOURS_BEFORE:
        ReminderRule.objects.get_or_create(hours_before=int(hours))


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0002_reminderrule_sentreminder"),
    ]

    operations = [
        migrations.RunPython(seed_default_reminder_rules, noop),
    ]
