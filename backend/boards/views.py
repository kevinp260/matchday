from django.shortcuts import get_object_or_404
from kvn_notify import notify
from rest_framework import generics

from events.models import Event
from events.services import users_with_ids
from teams.models import Membership
from teams.permissions import get_membership_or_404, is_coach_or_admin, require_coach_or_admin

from .models import Announcement, Comment
from .serializers import AnnouncementSerializer, CommentSerializer


class TeamAnnouncementsView(generics.ListCreateAPIView):
    serializer_class = AnnouncementSerializer

    def get_queryset(self):
        get_membership_or_404(self.request.user, self.kwargs["team_id"])
        qs = Announcement.objects.filter(team_id=self.kwargs["team_id"]).select_related(
            "author__user"
        )
        if self.request.query_params.get("pinned") == "true":
            qs = qs.filter(is_pinned=True)
        return qs

    def perform_create(self, serializer):
        membership = get_membership_or_404(self.request.user, self.kwargs["team_id"])
        require_coach_or_admin(membership)
        announcement = serializer.save(team_id=self.kwargs["team_id"], author=membership)

        teammate_ids = (
            Membership.objects.filter(team_id=self.kwargs["team_id"])
            .exclude(id=membership.id)
            .values_list("user_id", flat=True)
        )
        notify(
            users_with_ids(teammate_ids),
            "announcement.posted",
            {"team_id": self.kwargs["team_id"], "text": announcement.body[:120]},
        )


class AnnouncementDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = AnnouncementSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return Announcement.objects.filter(
            team__memberships__user=self.request.user
        ).select_related("author__user")

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method in ("PUT", "PATCH", "DELETE"):
            membership = get_membership_or_404(request.user, obj.team_id)
            require_coach_or_admin(membership)


class EventCommentsView(generics.ListCreateAPIView):
    serializer_class = CommentSerializer

    def get_event(self):
        return get_object_or_404(Event, id=self.kwargs["event_id"])

    def get_queryset(self):
        event = self.get_event()
        get_membership_or_404(self.request.user, event.team_id)
        return Comment.objects.filter(event=event).select_related("author__user")

    def perform_create(self, serializer):
        event = self.get_event()
        membership = get_membership_or_404(self.request.user, event.team_id)
        serializer.save(event=event, author=membership)


class CommentDetailView(generics.DestroyAPIView):
    serializer_class = CommentSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return Comment.objects.filter(event__team__memberships__user=self.request.user)

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method == "DELETE":
            membership = get_membership_or_404(request.user, obj.event.team_id)
            is_author = obj.author_id == membership.id
            if not (is_author or is_coach_or_admin(membership)):
                self.permission_denied(
                    request, message="You can only delete your own comments."
                )
