from rest_framework import serializers

from .models import User


class MeSerializer(serializers.ModelSerializer):
    has_usable_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ["id", "email", "name", "preferred_foot", "has_usable_password"]
        read_only_fields = ["id", "email", "has_usable_password"]

    def get_has_usable_password(self, obj):
        return obj.has_usable_password()
