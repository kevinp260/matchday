from django.urls import path

from .views import (
    AnnouncementDetailView,
    CommentDetailView,
    EventCommentsView,
    TeamAnnouncementsView,
)

urlpatterns = [
    path(
        "teams/<uuid:team_id>/announcements/",
        TeamAnnouncementsView.as_view(),
        name="team-announcements",
    ),
    path(
        "announcements/<uuid:id>/",
        AnnouncementDetailView.as_view(),
        name="announcement-detail",
    ),
    path(
        "events/<uuid:event_id>/comments/",
        EventCommentsView.as_view(),
        name="event-comments",
    ),
    path("comments/<uuid:id>/", CommentDetailView.as_view(), name="comment-detail"),
]
