from django.db import migrations

POSITIONS = [
    ("GK", "Goalkeeper", "goalkeeper"),
    ("CB", "Centre Back", "defender"),
    ("LB", "Left Back", "defender"),
    ("RB", "Right Back", "defender"),
    ("DM", "Defensive Midfielder", "midfielder"),
    ("CM", "Central Midfielder", "midfielder"),
    ("CAM", "Attacking Midfielder", "midfielder"),
    ("LW", "Left Winger", "forward"),
    ("RW", "Right Winger", "forward"),
    ("ST", "Striker", "forward"),
]


def seed_positions(apps, schema_editor):
    Position = apps.get_model("teams", "Position")
    for sort_order, (code, name, group) in enumerate(POSITIONS):
        Position.objects.update_or_create(
            code=code, defaults={"name": name, "group": group, "sort_order": sort_order}
        )


def unseed_positions(apps, schema_editor):
    Position = apps.get_model("teams", "Position")
    Position.objects.filter(code__in=[code for code, _, _ in POSITIONS]).delete()


class Migration(migrations.Migration):

    dependencies = [
        ("teams", "0002_membershipposition_position_membership_availability_and_more"),
    ]

    operations = [
        migrations.RunPython(seed_positions, unseed_positions),
    ]
