from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import MembershipDetailView, PositionListView, TeamMembersView, TeamViewSet

router = DefaultRouter()
router.register("teams", TeamViewSet, basename="team")

urlpatterns = router.urls + [
    path("teams/<uuid:team_id>/members/", TeamMembersView.as_view(), name="team-members"),
    path("members/<uuid:id>/", MembershipDetailView.as_view(), name="membership-detail"),
    path("positions/", PositionListView.as_view(), name="position-list"),
]
