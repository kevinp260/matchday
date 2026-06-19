from django.contrib import admin

from .models import Rating, RatingAttribute


@admin.register(RatingAttribute)
class RatingAttributeAdmin(admin.ModelAdmin):
    list_display = ["name", "team", "scale_max", "sort_order", "is_active"]
    list_filter = ["is_active", "team"]


@admin.register(Rating)
class RatingAdmin(admin.ModelAdmin):
    list_display = ["membership", "attribute", "event", "value", "rated_by", "created_at"]
    list_filter = ["attribute"]
