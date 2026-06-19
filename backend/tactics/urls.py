from django.urls import path

from .views import EventLineupView, LineupBenchView, LineupSlotDetailView

urlpatterns = [
    path("events/<uuid:event_id>/lineup/", EventLineupView.as_view(), name="event-lineup"),
    path(
        "events/<uuid:event_id>/lineup/bench/",
        LineupBenchView.as_view(),
        name="lineup-bench",
    ),
    path("slots/<uuid:id>/", LineupSlotDetailView.as_view(), name="lineup-slot-detail"),
]
