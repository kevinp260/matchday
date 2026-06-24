from django.contrib import admin

from .models import Attendance, Event, ReminderRule, SentReminder


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ["type", "team", "title", "opponent", "start_time", "status"]
    list_filter = ["type", "status", "team"]
    search_fields = ["title", "opponent", "team__name"]


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ["event", "membership", "status", "responded_at"]
    list_filter = ["status"]


@admin.register(ReminderRule)
class ReminderRuleAdmin(admin.ModelAdmin):
    list_display = ["kind", "minutes_before", "enabled"]
    list_filter = ["kind"]
    list_editable = ["enabled"]
    ordering = ["kind", "-minutes_before"]


@admin.register(SentReminder)
class SentReminderAdmin(admin.ModelAdmin):
    list_display = ["event", "rule", "sent_at"]
    list_filter = ["rule"]
    search_fields = ["event__title", "event__opponent"]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
