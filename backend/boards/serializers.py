from rest_framework import serializers

from events.serializers import MembershipSummarySerializer

from .models import Announcement, Comment


class AnnouncementSerializer(serializers.ModelSerializer):
    author = MembershipSummarySerializer(read_only=True)

    class Meta:
        model = Announcement
        fields = ["id", "team", "author", "body", "is_pinned", "created_at"]
        read_only_fields = ["id", "team", "author", "created_at"]


class CommentSerializer(serializers.ModelSerializer):
    author = MembershipSummarySerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ["id", "event", "author", "body", "created_at"]
        read_only_fields = ["id", "event", "author", "created_at"]
