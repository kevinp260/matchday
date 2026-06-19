from datetime import date, timedelta

from .models import Event

MAX_RECURRING_OCCURRENCES = 52


def generate_recurring_events(event: Event) -> list[Event]:
    """Materialize weekly occurrences from event.recurrence_rule = {"until": "<ISO date>"}.

    Each occurrence is an independent Event row with its own attendance --
    never an abstract series.
    """
    rule = event.recurrence_rule
    if not rule or event.type != Event.Type.TRAINING:
        return []

    until = date.fromisoformat(rule["until"])
    created: list[Event] = []
    occurrence_start = event.start_time
    while len(created) < MAX_RECURRING_OCCURRENCES:
        occurrence_start = occurrence_start + timedelta(days=7)
        if occurrence_start.date() > until:
            break
        delta = occurrence_start - event.start_time
        created.append(
            Event.objects.create(
                team=event.team,
                type=event.type,
                title=event.title,
                start_time=occurrence_start,
                end_time=event.end_time + delta if event.end_time else None,
                meet_time=event.meet_time + delta if event.meet_time else None,
                location=event.location,
                notes=event.notes,
                created_by=event.created_by,
                recurrence_rule=event.recurrence_rule,
            )
        )
    return created
