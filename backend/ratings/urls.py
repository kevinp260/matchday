from django.urls import path

from .views import (
    EventRatingsBulkView,
    MemberRatingsView,
    RatingAttributeDetailView,
    RatingAttributeListCreateView,
)

urlpatterns = [
    path(
        "teams/<uuid:team_id>/rating-attributes/",
        RatingAttributeListCreateView.as_view(),
        name="rating-attribute-list-create",
    ),
    path(
        "rating-attributes/<uuid:id>/",
        RatingAttributeDetailView.as_view(),
        name="rating-attribute-detail",
    ),
    path(
        "members/<uuid:membership_id>/ratings/",
        MemberRatingsView.as_view(),
        name="member-ratings",
    ),
    path(
        "events/<uuid:event_id>/ratings/bulk/",
        EventRatingsBulkView.as_view(),
        name="event-ratings-bulk",
    ),
]
