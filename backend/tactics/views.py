from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from events.models import Attendance, Event
from notifications.services import notify_users
from teams.models import Membership
from teams.permissions import get_membership_or_404, require_coach_or_admin

from events.services import format_event_time

from .models import Lineup, LineupSlot
from .serializers import LineupCreateSerializer, LineupSerializer, LineupSlotSerializer
from .services import seed_lineup_slots


def _notify_selected(member: Membership, event: Event) -> None:
    notify_users(
        [member.user_id],
        title="You're in the squad",
        body=f"{event.title or event.get_type_display()} · {format_event_time(event.start_time)}",
        url=f"/teams/{event.team_id}/schedule/{event.id}/tactics",
    )


def _require_attending(membership, event):
    """A membership being placed in a lineup must have RSVP'd attending for this event."""
    is_attending = Attendance.objects.filter(
        event=event, membership=membership, status=Attendance.Status.ATTENDING
    ).exists()
    if not is_attending:
        raise ValidationError(
            {"membership_id": "Only members who RSVP'd attending can be added to the lineup."}
        )


class EventLineupView(APIView):
    def get(self, request, event_id):
        event = get_object_or_404(Event, id=event_id)
        get_membership_or_404(request.user, event.team_id)
        lineup = get_object_or_404(Lineup, event=event)
        return Response(LineupSerializer(lineup).data)

    def put(self, request, event_id):
        event = get_object_or_404(Event, id=event_id)
        membership = get_membership_or_404(request.user, event.team_id)
        require_coach_or_admin(membership)

        serializer = LineupCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        lineup, _ = Lineup.objects.update_or_create(
            event=event,
            defaults={
                "format": serializer.validated_data["format"],
                "formation": serializer.validated_data.get("formation", ""),
            },
        )
        lineup.slots.all().delete()
        seed_lineup_slots(lineup, lineup.formation)

        return Response(LineupSerializer(lineup).data, status=status.HTTP_200_OK)


class LineupSlotDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = LineupSlotSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return LineupSlot.objects.filter(
            lineup__event__team__memberships__user=self.request.user
        ).select_related("membership__user", "position", "lineup__event")

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method in ("PUT", "PATCH", "DELETE"):
            membership = get_membership_or_404(request.user, obj.lineup.event.team_id)
            require_coach_or_admin(membership)

    def perform_update(self, serializer):
        instance = serializer.instance
        previous_membership_id = instance.membership_id
        new_membership = None
        if "membership" in serializer.validated_data:
            new_membership = serializer.validated_data["membership"]
            if new_membership is not None:
                _require_attending(new_membership, instance.lineup.event)
                already_placed = (
                    LineupSlot.objects.filter(lineup=instance.lineup, membership=new_membership)
                    .exclude(pk=instance.pk)
                    .exists()
                )
                if already_placed:
                    raise ValidationError(
                        {"membership_id": "This player is already placed in the lineup."}
                    )
        serializer.save()
        if new_membership is not None and new_membership.id != previous_membership_id:
            _notify_selected(new_membership, instance.lineup.event)

    def perform_destroy(self, instance):
        if instance.role != LineupSlot.Role.BENCH:
            raise ValidationError({"detail": "Only bench slots can be deleted."})
        instance.delete()


class LineupBenchView(APIView):
    def post(self, request, event_id):
        event = get_object_or_404(Event, id=event_id)
        coach_membership = get_membership_or_404(request.user, event.team_id)
        require_coach_or_admin(coach_membership)

        lineup = get_object_or_404(Lineup, event=event)

        membership_id = request.data.get("membership_id")
        if not membership_id:
            raise ValidationError({"membership_id": "This field is required."})
        member = get_object_or_404(Membership, id=membership_id, team=event.team)

        _require_attending(member, event)
        if LineupSlot.objects.filter(lineup=lineup, membership=member).exists():
            raise ValidationError(
                {"membership_id": "This player is already placed in the lineup."}
            )

        slot = LineupSlot.objects.create(
            lineup=lineup, membership=member, role=LineupSlot.Role.BENCH, x=0.5, y=0.95
        )
        _notify_selected(member, event)
        return Response(LineupSlotSerializer(slot).data, status=status.HTTP_201_CREATED)
