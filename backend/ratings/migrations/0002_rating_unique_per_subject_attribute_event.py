from django.db import migrations, models


def dedupe_ratings(apps, schema_editor):
    """Keep only the newest rating per (membership, attribute, event) so the
    constraint below can be added to a database that already has duplicates."""
    Rating = apps.get_model("ratings", "Rating")
    seen = set()
    for rating in Rating.objects.order_by("-created_at", "-id").iterator():
        key = (rating.membership_id, rating.attribute_id, rating.event_id)
        if key in seen:
            rating.delete()
        else:
            seen.add(key)


class Migration(migrations.Migration):
    dependencies = [
        ("ratings", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(dedupe_ratings, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="rating",
            constraint=models.UniqueConstraint(
                fields=("membership", "attribute", "event"),
                name="unique_rating_per_subject_attribute_event",
                nulls_distinct=False,
            ),
        ),
    ]
