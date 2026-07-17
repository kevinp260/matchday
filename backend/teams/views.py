from django.shortcuts import get_object_or_404
from rest_framework import generics, mixins
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.viewsets import GenericViewSet

from .models import Membership, Position, Team, generate_join_code
from .permissions import (
    TeamMemberPermission,
    can_edit_membership,
    get_membership_or_404,
    require_admin,
    require_coach_or_admin,
)
from .serializers import MembershipSerializer, PositionSerializer, TeamSerializer


class TeamViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    GenericViewSet,
):
    serializer_class = TeamSerializer
    permission_classes = [IsAuthenticated, TeamMemberPermission]
    # No scope on the viewset itself; declared so the code-endpoint actions
    # below may override it per-action (DRF only accepts @action initkwargs
    # for attributes that already exist on the class).
    throttle_scope = None

    def get_queryset(self):
        return Team.objects.filter(memberships__user=self.request.user).distinct()

    def perform_create(self, serializer):
        team = serializer.save(created_by=self.request.user)
        Membership.objects.create(user=self.request.user, team=team, role=Membership.Role.ADMIN)

    @action(detail=True, methods=["post"], url_path="regenerate-code")
    def regenerate_code(self, request, pk=None):
        # self.get_object() already enforces TeamMemberPermission, which
        # requires coach/admin for non-safe methods -- no extra check needed.
        team = self.get_object()
        team.join_code = generate_join_code()
        team.save(update_fields=["join_code"])
        return Response(TeamSerializer(team).data)

    # Both code endpoints are throttled hard: the code space (31^6) is huge
    # relative to these rates, but without a limit nothing else slows down
    # someone scripting guesses at team codes.
    @action(
        detail=False,
        methods=["get"],
        url_path=r"by-code/(?P<code>[^/.]+)",
        permission_classes=[AllowAny],
        throttle_classes=[ScopedRateThrottle],
        throttle_scope="join-code-resolve",
    )
    def by_code(self, request, code=None):
        team = get_object_or_404(Team, join_code=code.upper())
        return Response({"name": team.name})

    @action(
        detail=False,
        methods=["post"],
        url_path="join-by-code",
        permission_classes=[IsAuthenticated],
        throttle_classes=[ScopedRateThrottle],
        throttle_scope="join-code-join",
    )
    def join_by_code(self, request):
        code = request.data.get("code", "")
        team = get_object_or_404(Team, join_code=code.upper())
        membership, _ = Membership.objects.get_or_create(
            user=request.user, team=team, defaults={"role": Membership.Role.PLAYER}
        )
        return Response(MembershipSerializer(membership).data)


class TeamMembersView(generics.ListAPIView):
    serializer_class = MembershipSerializer

    def get_queryset(self):
        get_membership_or_404(self.request.user, self.kwargs["team_id"])
        return (
            Membership.objects.filter(team_id=self.kwargs["team_id"])
            .select_related("user")
            .prefetch_related("membership_positions__position")
        )


class PositionListView(generics.ListAPIView):
    serializer_class = PositionSerializer
    queryset = Position.objects.all()


class MembershipDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MembershipSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return (
            Membership.objects.filter(team__memberships__user=self.request.user)
            .select_related("user", "team")
            .prefetch_related("membership_positions__position")
        )

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method in ("PUT", "PATCH"):
            if not can_edit_membership(request.user, obj):
                self.permission_denied(request, message="You can only edit your own profile.")
            if "is_captain" in request.data:
                requester_membership = get_membership_or_404(request.user, obj.team_id)
                require_coach_or_admin(requester_membership)
            if "role" in request.data:
                requester_membership = get_membership_or_404(request.user, obj.team_id)
                require_admin(requester_membership)
        if request.method == "DELETE" and obj.user_id != request.user.id:
            self.permission_denied(request, message="You can only leave a team yourself.")

    def perform_update(self, serializer):
        if serializer.validated_data.get("is_captain"):
            Membership.objects.filter(team=serializer.instance.team, is_captain=True).exclude(
                pk=serializer.instance.pk
            ).update(is_captain=False)
        serializer.save()

    def perform_destroy(self, instance):
        other_memberships = Membership.objects.filter(team_id=instance.team_id).exclude(
            pk=instance.pk
        )
        if not other_memberships.exists():
            # Leaving member was the last one on the team -- nothing left to
            # manage, so the team and all its history go with them.
            instance.team.delete()
            return
        if instance.role == Membership.Role.ADMIN and not other_memberships.filter(
            role=Membership.Role.ADMIN
        ).exists():
            raise ValidationError(
                "Promote another member to admin before leaving, so the team still has one."
            )
        instance.delete()
