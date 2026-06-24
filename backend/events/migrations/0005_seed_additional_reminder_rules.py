from django.conf import settings
from django.db import migrations


def seed_additional_reminder_rules(apps, schema_editor):
    ReminderRule = apps.get_model("events", "ReminderRule")
    for minutes in settings.DEFAULT_REMINDER_MINUTES_BEFORE:
        ReminderRule.objects.get_or_create(kind="kickoff", minutes_before=int(minutes))
    for days in settings.DEFAULT_RSVP_REMINDER_DAYS_BEFORE:
        ReminderRule.objects.get_or_create(kind="rsvp", minutes_before=int(days) * 1440)


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("events", "0004_alter_reminderrule_options_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_additional_reminder_rules, noop),
    ]
