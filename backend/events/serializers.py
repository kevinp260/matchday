from datetime import date

from rest_framework import serializers

from teams.models import Membership
from teams.serializers import UserSummarySerializer

from .models import Attendance, Event


class MembershipSummarySerializer(serializers.ModelSerializer):
    user = UserSummarySerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "user", "role"]


class EventSerializer(serializers.ModelSerializer):
    class Meta:
        model = Event
        fields = [
            "id",
            "team",
            "type",
            "status",
            "title",
            "start_time",
            "end_time",
            "meet_time",
            "location",
            "notes",
            "created_by",
            "opponent",
            "home_away",
            "our_score",
            "opponent_score",
            "recurrence_rule",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "team",
            "status",
            "created_by",
            "our_score",
            "opponent_score",
            "created_at",
        ]

    def validate_recurrence_rule(self, value):
        if value is None:
            return value
        until = value.get("until")
        if not until:
            raise serializers.ValidationError("recurrence_rule must include an 'until' date.")
        try:
            until_date = date.fromisoformat(until)
        except (TypeError, ValueError):
            raise serializers.ValidationError(
                "recurrence_rule.until must be an ISO date (YYYY-MM-DD)."
            )
        return {"until": until_date.isoformat()}

    def validate(self, attrs):
        event_type = attrs.get("type", getattr(self.instance, "type", None))
        if attrs.get("recurrence_rule") and event_type != Event.Type.TRAINING:
            raise serializers.ValidationError({"recurrence_rule": "Only trainings can recur."})
        return attrs


class AttendanceSerializer(serializers.ModelSerializer):
    membership = MembershipSummarySerializer(read_only=True)

    class Meta:
        model = Attendance
        fields = ["id", "membership", "status", "reason", "responded_at"]


class ResultInputSerializer(serializers.Serializer):
    our_score = serializers.IntegerField(min_value=0, allow_null=True)
    opponent_score = serializers.IntegerField(min_value=0, allow_null=True)


class TeamRecordSerializer(serializers.Serializer):
    played = serializers.IntegerField()
    wins = serializers.IntegerField()
    draws = serializers.IntegerField()
    losses = serializers.IntegerField()
    goals_for = serializers.IntegerField()
    goals_against = serializers.IntegerField()
    form = serializers.ListField(child=serializers.ChoiceField(choices=["W", "D", "L"]))
