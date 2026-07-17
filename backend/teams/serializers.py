from rest_framework import serializers

from users.models import User

from .models import Membership, MembershipPosition, Position, Team


class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = ["id", "name", "crest", "join_code", "created_by", "created_at"]
        read_only_fields = ["id", "join_code", "created_by", "created_at"]


class UserSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "name", "preferred_foot"]


class PositionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Position
        fields = ["id", "code", "name", "group", "sort_order"]


class MembershipPositionSerializer(serializers.ModelSerializer):
    code = serializers.CharField(source="position.code")
    name = serializers.CharField(source="position.name")
    group = serializers.CharField(source="position.group")

    class Meta:
        model = MembershipPosition
        fields = ["code", "name", "group", "order"]


class MembershipSerializer(serializers.ModelSerializer):
    user = UserSummarySerializer(read_only=True)
    positions = MembershipPositionSerializer(
        source="membership_positions", many=True, read_only=True
    )
    position_codes = serializers.ListField(
        child=serializers.CharField(), write_only=True, required=False
    )

    class Meta:
        model = Membership
        fields = [
            "id",
            "user",
            "team",
            "role",
            "jersey_number",
            "is_captain",
            "availability",
            "availability_note",
            "available_from",
            "positions",
            "position_codes",
            "joined_at",
        ]
        read_only_fields = ["id", "team", "joined_at"]
        extra_kwargs = {
            "jersey_number": {"min_value": 0, "max_value": 99},
        }

    def validate_position_codes(self, codes):
        if len(codes) != len(set(codes)):
            raise serializers.ValidationError("Position codes must not repeat.")
        found = set(Position.objects.filter(code__in=codes).values_list("code", flat=True))
        missing = set(codes) - found
        if missing:
            raise serializers.ValidationError(
                f"Unknown position code(s): {', '.join(sorted(missing))}"
            )
        return codes

    def update(self, instance, validated_data):
        codes = validated_data.pop("position_codes", None)
        instance = super().update(instance, validated_data)
        if codes is not None:
            positions = Position.objects.in_bulk(codes, field_name="code")
            instance.membership_positions.all().delete()
            MembershipPosition.objects.bulk_create(
                [
                    MembershipPosition(membership=instance, position=positions[code], order=i)
                    for i, code in enumerate(codes)
                ]
            )
        return instance
