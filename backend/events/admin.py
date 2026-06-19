from django.contrib import admin

from .models import Attendance, Event


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["type", "team", "title", "opponent", "start_time"]
    list_filter = ["type", "team"]
    search_fields = ["title", "opponent", "team__name"]


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ["event", "membership", "status", "responded_at"]
    list_filter = ["status"]
