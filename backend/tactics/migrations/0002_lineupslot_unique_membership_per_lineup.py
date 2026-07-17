from django.db import migrations, models


def dedupe_slots(apps, schema_editor):
    """Unassign/remove duplicate placements of the same player in a lineup so
    the constraint below can be added to a database that already has them.

    Starters are visited first (role sorts "starter" > "bench" descending) so
    a player somehow placed both on the pitch and on the bench keeps their
    pitch slot; a duplicate starter slot is emptied rather than deleted since
    the slot itself is still a formation position, while a duplicate bench
    row carries no other information and is just removed.
    """
    LineupSlot = apps.get_model("tactics", "LineupSlot")
    seen = set()
    for slot in LineupSlot.objects.exclude(membership=None).order_by("-role", "id"):
        key = (slot.lineup_id, slot.membership_id)
        if key not in seen:
            seen.add(key)
            continue
        if slot.role == "starter":
            slot.membership = None
            slot.save(update_fields=["membership"])
        else:
            slot.delete()


class Migration(migrations.Migration):
    dependencies = [
        ("tactics", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(dedupe_slots, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="lineupslot",
            constraint=models.UniqueConstraint(
                fields=("lineup", "membership"),
                condition=models.Q(membership__isnull=False),
                name="unique_membership_per_lineup",
            ),
        ),
    ]
