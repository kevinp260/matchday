"""Create the table behind the database cache (settings.CACHES).

A cache table isn't a model, so `migrate` wouldn't create it on its own; doing
it here means the normal deploy step (`make migrate`) is enough.
"""

from django.core.management import call_command
from django.db import migrations


def create_cache_table(apps, schema_editor):
    call_command("createcachetable", database=schema_editor.connection.alias, verbosity=0)


class Migration(migrations.Migration):
    dependencies = [
        ("users", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(create_cache_table, migrations.RunPython.noop),
    ]
