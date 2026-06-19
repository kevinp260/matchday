from django.contrib import admin

from .models import Lineup, LineupSlot


class LineupSlotInline(admin.TabularInline):
    model = LineupSlot
    extra = 0


@admin.register(Lineup)
class LineupAdmin(admin.ModelAdmin):
    list_display = ["event", "format", "formation", "created_at"]
    inlines = [LineupSlotInline]


@admin.register(LineupSlot)
class LineupSlotAdmin(admin.ModelAdmin):
    list_display = ["lineup", "role", "position", "membership", "x", "y"]
    list_filter = ["role"]
