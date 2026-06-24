from django.urls import path

from .views import (
    EventAttendanceListView,
    EventCancelView,
    EventDetailView,
    EventResultView,
    MyAttendanceView,
    TeamEventsView,
    TeamRecordView,
)

urlpatterns = [
    path("teams/<uuid:team_id>/events/", TeamEventsView.as_view(), name="team-events"),
    path("teams/<uuid:team_id>/record/", TeamRecordView.as_view(), name="team-record"),
    path("events/<uuid:id>/", EventDetailView.as_view(), name="event-detail"),
    path("events/<uuid:id>/result/", EventResultView.as_view(), name="event-result"),
    path("events/<uuid:id>/cancel/", EventCancelView.as_view(), name="event-cancel"),
    path(
        "events/<uuid:event_id>/attendance/",
        EventAttendanceListView.as_view(),
        name="event-attendance-list",
    ),
    path(
        "events/<uuid:event_id>/attendance/me/",
        MyAttendanceView.as_view(),
        name="event-attendance-me",
    ),
]
