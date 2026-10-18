"""Every push notification Matchday sends, declared once.

kvn-notify loads this module at startup. Senders call
`notify(users, "<key>", context)`; the context fills the {placeholders} below.
Each type can be switched off per user in Settings (none of them is required).
"""

from kvn_notify import NotificationType, register

EVENT_URL = "/teams/{team_id}/schedule/{event_id}"

register(
    NotificationType(
        key="event.created",
        title="New {event_type} scheduled",
        body="{event_name} · {when}",
        url=EVENT_URL,
        description="A coach schedules a new match or training",
    )
)

register(
    NotificationType(
        key="event.reminder",
        title="Reminder: {event_name} in {lead_time}",
        body="{when_and_where}",
        url=EVENT_URL,
        # A newer reminder for the same event replaces the older one on the phone.
        tag="reminder-{event_id}",
        description="Before kick-off of an event you're going to",
    )
)

register(
    NotificationType(
        key="event.rsvp_reminder",
        title="RSVP needed: {event_name}",
        body="Let your coach know if you can make it · {when}",
        url=EVENT_URL,
        tag="rsvp-{event_id}",
        description="When you haven't answered whether you're coming",
    )
)

register(
    NotificationType(
        key="event.cancelled",
        title="Cancelled: {event_name}",
        body="Was {when_and_where}",
        url=EVENT_URL,
        tag="reminder-{event_id}",
        urgency="high",
        description="An event you might be going to is cancelled",
    )
)

register(
    NotificationType(
        key="event.result_needed",
        title="Enter the result: {event_name}",
        body="{when} · still no score recorded",
        url=EVENT_URL,
        description="Coaches: a finished match still has no score",
    )
)

register(
    NotificationType(
        key="lineup.selected",
        title="You're in the squad",
        body="{event_name} · {when}",
        url=EVENT_URL + "/tactics",
        description="You're picked for a match or training",
    )
)

register(
    NotificationType(
        key="announcement.posted",
        title="New announcement",
        body="{text}",
        url="/teams/{team_id}",
        description="A coach posts an announcement",
    )
)
