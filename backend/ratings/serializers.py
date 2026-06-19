from rest_framework import serializers

from events.serializers import MembershipSummarySerializer
from teams.models import Membership

from .models import Rating, RatingAttribute


class RatingAttributeSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingAttribute
        fields = ["id", "team", "name", "scale_max", "sort_order", "is_active"]
        read_only_fields = ["id", "team"]


class RatingSerializer(serializers.ModelSerializer):
    rated_by = MembershipSummarySerializer(read_only=True)

    class Meta:
        model = Rating
        fields = ["id", "membership", "attribute", "event", "value", "rated_by", "created_at"]
        read_only_fields = ["id", "membership", "rated_by", "created_at"]


class BulkRatingItemSerializer(serializers.Serializer):
    membership = serializers.PrimaryKeyRelatedField(queryset=Membership.objects.all())
    attribute = serializers.PrimaryKeyRelatedField(
        queryset=RatingAttribute.objects.all(), required=False, allow_null=True
    )
    value = serializers.FloatField()
