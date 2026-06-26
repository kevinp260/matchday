from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from notifications.services import notify_users
from teams.models import Membership
from teams.permissions import get_membership_or_404, require_coach_or_admin

from .models import Attendance, Event
from .serializers import (
    AttendanceSerializer,
    EventSerializer,
    ResultInputSerializer,
    TeamRecordSerializer,
)
from .services import cancel_event, describe_event, format_event_time, generate_recurring_events


class TeamEventsView(generics.ListCreateAPIView):
    serializer_class = EventSerializer

    def get_queryset(self):
        get_membership_or_404(self.request.user, self.kwargs["team_id"])
        qs = Event.objects.filter(team_id=self.kwargs["team_id"])

        event_type = self.request.query_params.get("type")
        if event_type:
            qs = qs.filter(type=event_type)

        when = self.request.query_params.get("when")
        now = timezone.now()
        if when == "upcoming":
            qs = qs.filter(start_time__gte=now)
        elif when == "past":
            qs = qs.filter(start_time__lt=now)

        return qs

    def perform_create(self, serializer):
        membership = get_membership_or_404(self.request.user, self.kwargs["team_id"])
        require_coach_or_admin(membership)
        event = serializer.save(team_id=self.kwargs["team_id"], created_by=membership)
        generate_recurring_events(event)

        teammate_ids = (
            Membership.objects.filter(team_id=event.team_id)
            .exclude(id=membership.id)
            .values_list("user_id", flat=True)
        )
        notify_users(
            teammate_ids,
            title=f"New {event.get_type_display().lower()} scheduled",
            body=f"{describe_event(event)} · {format_event_time(event.start_time)}",
            url=f"/teams/{event.team_id}/schedule/{event.id}",
        )


class EventDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = EventSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return Event.objects.filter(team__memberships__user=self.request.user)

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method in ("PUT", "PATCH"):
            membership = get_membership_or_404(request.user, obj.team_id)
            require_coach_or_admin(membership)


class EventAttendanceListView(generics.ListAPIView):
    serializer_class = AttendanceSerializer

    def get_queryset(self):
        event = get_object_or_404(Event, id=self.kwargs["event_id"])
        get_membership_or_404(self.request.user, event.team_id)
        return Attendance.objects.filter(event_id=self.kwargs["event_id"]).select_related(
            "membership__user"
        )


class MyAttendanceInputSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Attendance.Status.choices)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


class MyAttendanceView(APIView):
    def put(self, request, event_id):
        event = get_object_or_404(Event, id=event_id)
        membership = get_membership_or_404(request.user, event.team_id)

        if event.status == Event.Status.CANCELLED:
            raise ValidationError({"detail": "This event has been cancelled."})

        input_serializer = MyAttendanceInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)

        attendance, _ = Attendance.objects.update_or_create(
            event=event, membership=membership, defaults=input_serializer.validated_data
        )
        return Response(AttendanceSerializer(attendance).data)


class EventResultView(APIView):
    def put(self, request, id):
        event = get_object_or_404(Event, id=id)
        membership = get_membership_or_404(request.user, event.team_id)
        require_coach_or_admin(membership)

        if event.type != Event.Type.MATCH:
            raise ValidationError({"detail": "Only matches have a result."})
        if event.status == Event.Status.CANCELLED:
            raise ValidationError({"detail": "This event has been cancelled."})

        input_serializer = ResultInputSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)

        event.our_score = input_serializer.validated_data["our_score"]
        event.opponent_score = input_serializer.validated_data["opponent_score"]
        event.save(update_fields=["our_score", "opponent_score"])
        return Response(EventSerializer(event).data)


class EventCancelView(APIView):
    def post(self, request, id):
        event = get_object_or_404(Event, id=id)
        membership = get_membership_or_404(request.user, event.team_id)
        require_coach_or_admin(membership)

        if event.status == Event.Status.CANCELLED:
            raise ValidationError({"detail": "This event is already cancelled."})
        if event.start_time <= timezone.now():
            raise ValidationError({"detail": "Can't cancel an event that has already started."})

        cancel_event(event)
        return Response(EventSerializer(event).data)


class TeamRecordView(APIView):
    def get(self, request, team_id):
        get_membership_or_404(request.user, team_id)

        matches = Event.objects.filter(
            team_id=team_id,
            type=Event.Type.MATCH,
            our_score__isnull=False,
            opponent_score__isnull=False,
        ).order_by("start_time")

        wins = draws = losses = goals_for = goals_against = 0
        form: list[str] = []
        for match in matches:
            goals_for += match.our_score
            goals_against += match.opponent_score
            if match.our_score > match.opponent_score:
                wins += 1
                form.append("W")
            elif match.our_score == match.opponent_score:
                draws += 1
                form.append("D")
            else:
                losses += 1
                form.append("L")

        data = {
            "played": wins + draws + losses,
            "wins": wins,
            "draws": draws,
            "losses": losses,
            "goals_for": goals_for,
            "goals_against": goals_against,
            "form": form[-5:],
        }
        return Response(TeamRecordSerializer(data).data, status=status.HTTP_200_OK)
