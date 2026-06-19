import secrets

from django.db import migrations, models

import teams.models

JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


def backfill_join_codes(apps, schema_editor):
    Team = apps.get_model("teams", "Team")
    existing = set(Team.objects.exclude(join_code="").values_list("join_code", flat=True))
    for team in Team.objects.filter(join_code=""):
        while True:
            code = "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(6))
            if code not in existing:
                existing.add(code)
                break
        team.join_code = code
        team.save(update_fields=["join_code"])


def noop_reverse(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("teams", "0003_seed_positions"),
    ]

    operations = [
        migrations.AddField(
            model_name="team",
            name="join_code",
            field=models.CharField(blank=True, default="", max_length=6),
        ),
        migrations.RunPython(backfill_join_codes, noop_reverse),
        migrations.AlterField(
            model_name="team",
            name="join_code",
            field=models.CharField(
                default=teams.models.generate_join_code, max_length=6, unique=True
            ),
        ),
        migrations.RemoveField(
            model_name="invite",
            name="created_by",
        ),
        migrations.RemoveField(
            model_name="invite",
            name="team",
        ),
        migrations.DeleteModel(
            name="Invite",
        ),
    ]
