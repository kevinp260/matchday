from django.contrib import admin

from .models import Announcement, Comment


@admin.register(Announcement)
class AnnouncementAdmin(admin.ModelAdmin):
    list_display = ["team", "author", "is_pinned", "created_at"]
    list_filter = ["is_pinned", "team"]


@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ["event", "author", "created_at"]
