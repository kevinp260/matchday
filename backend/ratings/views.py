from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from events.models import Event
from teams.models import Membership
from teams.permissions import get_membership_or_404, require_coach_or_admin

from .models import Rating, RatingAttribute
from .serializers import BulkRatingItemSerializer, RatingAttributeSerializer, RatingSerializer


def _check_attribute_active_for_team(attribute, team_id):
    if attribute is None:
        return
    if attribute.team_id != team_id or not attribute.is_active:
        raise ValidationError(
            {"attribute": "This attribute isn't active for this team."}
        )


class RatingAttributeListCreateView(generics.ListCreateAPIView):
    serializer_class = RatingAttributeSerializer

    def get_queryset(self):
        get_membership_or_404(self.request.user, self.kwargs["team_id"])
        return RatingAttribute.objects.filter(team_id=self.kwargs["team_id"])

    def perform_create(self, serializer):
        membership = get_membership_or_404(self.request.user, self.kwargs["team_id"])
        require_coach_or_admin(membership)
        extra = {"team_id": self.kwargs["team_id"]}
        if "sort_order" not in self.request.data:
            extra["sort_order"] = RatingAttribute.objects.filter(
                team_id=self.kwargs["team_id"]
            ).count()
        serializer.save(**extra)


class RatingAttributeDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = RatingAttributeSerializer
    lookup_url_kwarg = "id"

    def get_queryset(self):
        return RatingAttribute.objects.filter(team__memberships__user=self.request.user)

    def check_object_permissions(self, request, obj):
        super().check_object_permissions(request, obj)
        if request.method in ("PUT", "PATCH", "DELETE"):
            membership = get_membership_or_404(request.user, obj.team_id)
            require_coach_or_admin(membership)

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            raise ValidationError(
                "This attribute already has ratings recorded against it and can't be "
                "deleted — retire it instead."
            )


class MemberRatingsView(generics.ListCreateAPIView):
    serializer_class = RatingSerializer

    def get_target_membership(self):
        return get_object_or_404(Membership, id=self.kwargs["membership_id"])

    def get_queryset(self):
        target = self.get_target_membership()
        requester_membership = get_membership_or_404(self.request.user, target.team_id)
        is_self = target.user_id == self.request.user.id
        if not is_self:
            require_coach_or_admin(requester_membership)

        qs = Rating.objects.filter(membership=target).select_related("attribute", "rated_by__user")
        event_id = self.request.query_params.get("event")
        if event_id:
            qs = qs.filter(event_id=event_id)
        else:
            qs = qs.filter(event__isnull=True)
        return qs

    def perform_create(self, serializer):
        target = self.get_target_membership()
        requester_membership = get_membership_or_404(self.request.user, target.team_id)
        require_coach_or_admin(requester_membership)

        attribute = serializer.validated_data.get("attribute")
        _check_attribute_active_for_team(attribute, target.team_id)
        event = serializer.validated_data.get("event")
        if event is not None and event.team_id != target.team_id:
            raise ValidationError({"event": "This event doesn't belong to the member's team."})

        rating, _ = Rating.objects.update_or_create(
            membership=target,
            attribute=attribute,
            event=event,
            defaults={
                "value": serializer.validated_data["value"],
                "rated_by": requester_membership,
            },
        )
        serializer.instance = rating


class EventRatingsBulkView(APIView):
    def post(self, request, event_id):
        event = get_object_or_404(Event, id=event_id)
        requester_membership = get_membership_or_404(request.user, event.team_id)
        require_coach_or_admin(requester_membership)

        items = request.data.get("ratings", [])
        serializer = BulkRatingItemSerializer(data=items, many=True)
        serializer.is_valid(raise_exception=True)

        results = []
        for item in serializer.validated_data:
            membership = item["membership"]
            attribute = item.get("attribute")
            if membership.team_id != event.team_id:
                raise ValidationError(
                    {"membership": "This member doesn't belong to the event's team."}
                )
            _check_attribute_active_for_team(attribute, event.team_id)

            rating, _ = Rating.objects.update_or_create(
                membership=membership,
                attribute=attribute,
                event=event,
                defaults={"value": item["value"], "rated_by": requester_membership},
            )
            results.append(rating)

        return Response(RatingSerializer(results, many=True).data)
