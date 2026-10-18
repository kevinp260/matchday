from datetime import date, datetime, timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.utils import timezone
from kvn_notify import notify

from teams.models import Membership

from .models import Attendance, Event, ReminderRule, SentReminder

MAX_RECURRING_OCCURRENCES = 52


def describe_event(event: Event) -> str:
    if event.title:
        return event.title
    if event.type == Event.Type.MATCH and event.opponent:
        return f"vs {event.opponent}"
    return event.get_type_display()


def format_event_time(value: datetime) -> str:
    """Render an event timestamp in the app's local timezone."""
    return timezone.localtime(value).strftime("%a %d %b, %H:%M")


def notification_context(event: Event) -> dict:
    """The values the event notification types (notifications/notification_types.py) fill in."""
    when = format_event_time(event.start_time)
    return {
        "team_id": event.team_id,
        "event_id": event.id,
        "event_name": describe_event(event),
        "event_type": event.get_type_display().lower(),
        "when": when,
        "when_and_where": f"{when} · {event.location}" if event.location else when,
    }


def users_with_ids(user_ids):
    """kvn-notify sends to users, not ids."""
    return get_user_model().objects.filter(pk__in=user_ids)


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


def _format_minutes(minutes: int) -> str:
    if minutes % 60 == 0:
        return f"{minutes // 60}h"
    return f"{minutes}m"


def _recipients_confirmed(event: Event):
    """Team members who've RSVP'd attending or maybe for this event."""
    return Membership.objects.filter(
        team_id=event.team_id,
        attendances__event=event,
        attendances__status__in=[Attendance.Status.ATTENDING, Attendance.Status.MAYBE],
    ).values_list("user_id", flat=True)


def _recipients_no_response(event: Event):
    """Team members who haven't RSVP'd at all yet for this event."""
    responded_user_ids = Attendance.objects.filter(event=event).values_list(
        "membership__user_id", flat=True
    )
    return Membership.objects.filter(team_id=event.team_id).exclude(
        user_id__in=responded_user_ids
    ).values_list("user_id", flat=True)


def _recipients_not_declined(event: Event):
    """Every member of the event's team, minus anyone who's already declined."""
    declined_user_ids = Attendance.objects.filter(
        event=event, status=Attendance.Status.DECLINED
    ).values_list("membership__user_id", flat=True)
    return Membership.objects.filter(team_id=event.team_id).exclude(
        user_id__in=declined_user_ids
    ).values_list("user_id", flat=True)


def _send_reminder(event: Event, rule: ReminderRule) -> bool:
    """Record + send one reminder. Returns False if it was already sent.

    The SentReminder unique_together is the actual dedup guard: the insert
    either succeeds (and we're the one sending it) or raises IntegrityError
    (someone -- another worker, an earlier tick -- already has), so this is
    safe under concurrent execution without any extra locking.
    """
    try:
        with transaction.atomic():
            SentReminder.objects.create(event=event, rule=rule)
    except IntegrityError:
        return False

    context = notification_context(event)
    if rule.kind == ReminderRule.Kind.RSVP:
        recipients = _recipients_no_response(event)
        type_key = "event.rsvp_reminder"
    else:
        recipients = _recipients_confirmed(event)
        type_key = "event.reminder"
        context["lead_time"] = _format_minutes(rule.minutes_before)

    notify(
        users_with_ids(recipients),
        type_key,
        context,
        dedupe_key=f"reminder:{event.id}:{rule.id}",
    )
    return True


def _send_due_reminders_for_kind(kind: str, now: datetime) -> int:
    """Fire the most-imminent due-and-unsent rule of `kind` for each event.

    A rule is "due" once the event is within `minutes_before` minutes of
    starting (and hasn't started yet) -- no separate time-window bookkeeping
    is needed because SentReminder already records exactly which (event,
    rule) pairs have fired, so this is naturally idempotent and tolerant of
    missed/delayed runs of the reminders loop.

    An event can have several rules of the same kind go "due" at once --
    e.g. one created with only an hour's notice is simultaneously within the
    24h/12h/3h/1h windows. Notifying for every one of those would spam the
    team with reminders that all say the same thing seconds apart, so only
    the smallest (most urgent) due rule actually sends; the rest are
    recorded as sent without notifying, since their lead time already lapsed.
    """
    rules = list(ReminderRule.objects.filter(enabled=True, kind=kind).order_by("minutes_before"))
    if not rules:
        return 0

    furthest_horizon = now + timedelta(minutes=rules[-1].minutes_before)
    candidate_events = Event.objects.filter(
        status=Event.Status.SCHEDULED, start_time__lte=furthest_horizon, start_time__gt=now
    )

    sent_count = 0
    for event in candidate_events:
        sent_rule_ids = set(
            SentReminder.objects.filter(event=event, rule__in=rules).values_list(
                "rule_id", flat=True
            )
        )
        due_rules = [
            rule
            for rule in rules
            if rule.id not in sent_rule_ids
            and event.start_time <= now + timedelta(minutes=rule.minutes_before)
        ]
        if not due_rules:
            continue

        notify_rule = due_rules[0]
        for rule in due_rules[1:]:
            SentReminder.objects.get_or_create(event=event, rule=rule)
        if _send_reminder(event, notify_rule):
            sent_count += 1
    return sent_count


def send_due_reminders(now: datetime | None = None) -> int:
    now = now or timezone.now()
    return sum(
        _send_due_reminders_for_kind(kind, now) for kind in ReminderRule.Kind.values
    )


def send_score_entry_reminders(now: datetime | None = None) -> int:
    """Nudge a team's coaches/admins if a match's result still isn't in.

    One-shot per event: score_reminder_sent_at is the dedup guard, claimed
    via an atomic conditional update (the .update() call only affects the
    row if it's still null) so concurrent workers can't double-send.
    """
    now = now or timezone.now()
    threshold = now - timedelta(minutes=settings.SCORE_ENTRY_REMINDER_MINUTES)
    due_events = Event.objects.filter(
        type=Event.Type.MATCH,
        status=Event.Status.SCHEDULED,
        our_score__isnull=True,
        opponent_score__isnull=True,
        start_time__lte=threshold,
        score_reminder_sent_at__isnull=True,
    )

    sent_count = 0
    for event in due_events:
        claimed = Event.objects.filter(pk=event.pk, score_reminder_sent_at__isnull=True).update(
            score_reminder_sent_at=now
        )
        if not claimed:
            continue

        coach_user_ids = Membership.objects.filter(
            team_id=event.team_id, role__in=[Membership.Role.COACH, Membership.Role.ADMIN]
        ).values_list("user_id", flat=True)
        notify(
            users_with_ids(coach_user_ids),
            "event.result_needed",
            notification_context(event),
            dedupe_key=f"result-needed:{event.id}",
        )
        sent_count += 1
    return sent_count


def cancel_event(event: Event) -> Event:
    """Flip an event to cancelled and notify the right audience -- never deletes it.

    Inside 24h of kickoff (the point the first kickoff reminder would have
    fired), the whole team minus explicit declines is told, since even
    non-responders need to know right away. Outside 24h, only players who'd
    already RSVP'd attending/maybe are notified -- no need to blast everyone
    over a cancellation weeks out that most people haven't even been asked
    about yet.

    Callers are responsible for validating the event isn't already
    cancelled/already started before calling this.
    """
    event.status = Event.Status.CANCELLED
    event.save(update_fields=["status"])

    if event.start_time <= timezone.now() + timedelta(hours=24):
        recipients = _recipients_not_declined(event)
    else:
        recipients = _recipients_confirmed(event)

    notify(
        users_with_ids(recipients),
        "event.cancelled",
        notification_context(event),
        dedupe_key=f"cancelled:{event.id}",
    )
    return event
