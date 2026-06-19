from rest_framework import serializers

from teams.models import Membership, Position
from teams.serializers import MembershipSerializer, PositionSerializer

from .models import Lineup, LineupSlot
from .services import parse_formation


class LineupSlotSerializer(serializers.ModelSerializer):
    # The full MembershipSerializer (not the lighter events.MembershipSummarySerializer)
    # specifically because it includes `positions` -- needed client-side to flag a
    # player placed outside their listed positions.
    membership = MembershipSerializer(read_only=True)
    position = PositionSerializer(read_only=True)
    membership_id = serializers.PrimaryKeyRelatedField(
        source="membership",
        queryset=Membership.objects.all(),
        write_only=True,
        required=False,
        allow_null=True,
    )
    position_id = serializers.PrimaryKeyRelatedField(
        source="position",
        queryset=Position.objects.all(),
        write_only=True,
        required=False,
        allow_null=True,
    )

    class Meta:
        model = LineupSlot
        fields = [
            "id",
            "lineup",
            "membership",
            "position",
            "membership_id",
            "position_id",
            "x",
            "y",
            "role",
        ]
        read_only_fields = ["id", "lineup"]


class LineupSerializer(serializers.ModelSerializer):
    slots = LineupSlotSerializer(many=True, read_only=True)

    class Meta:
        model = Lineup
        fields = ["id", "event", "format", "formation", "slots", "created_at"]
        read_only_fields = ["id", "event", "created_at"]


class LineupCreateSerializer(serializers.Serializer):
    format = serializers.ChoiceField(choices=[c[0] for c in Lineup.FORMAT_CHOICES])
    formation = serializers.CharField(required=False, allow_blank=True, default="")

    def validate(self, attrs):
        formation = attrs.get("formation", "")
        if formation:
            try:
                parse_formation(formation, attrs["format"])
            except ValueError as exc:
                raise serializers.ValidationError({"formation": str(exc)})
        return attrs
