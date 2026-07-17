from rest_framework import serializers

from events.serializers import MembershipSummarySerializer
from teams.models import Membership

from .models import Rating, RatingAttribute

# Rows without an attribute are the single overall match mark ("the 7.5"),
# which the whole UI renders out of 10.
MATCH_MARK_SCALE_MAX = 10


def _validate_value_on_scale(attrs):
    attribute = attrs.get("attribute")
    scale_max = attribute.scale_max if attribute is not None else MATCH_MARK_SCALE_MAX
    value = attrs["value"]
    if value < 0 or value > scale_max:
        raise serializers.ValidationError(
            {"value": f"Must be between 0 and {scale_max}."}
        )
    return attrs


class RatingAttributeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingAttribute
        fields = ["id", "team", "name", "scale_max", "sort_order", "is_active"]
        read_only_fields = ["id", "team"]
        extra_kwargs = {
            "scale_max": {"min_value": 1, "max_value": 100},
        }


class RatingSerializer(serializers.ModelSerializer):
    rated_by = MembershipSummarySerializer(read_only=True)

    class Meta:
        model = Rating
        fields = ["id", "membership", "attribute", "event", "value", "rated_by", "created_at"]
        read_only_fields = ["id", "membership", "rated_by", "created_at"]

    def validate(self, attrs):
        return _validate_value_on_scale(attrs)


class BulkRatingItemSerializer(serializers.Serializer):
    membership = serializers.PrimaryKeyRelatedField(queryset=Membership.objects.all())
    attribute = serializers.PrimaryKeyRelatedField(
        queryset=RatingAttribute.objects.all(), required=False, allow_null=True
    )
    value = serializers.FloatField()

    def validate(self, attrs):
        return _validate_value_on_scale(attrs)
