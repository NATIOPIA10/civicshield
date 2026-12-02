from django.contrib import admin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("action", "actor_username", "actor_role", "target_type", "target_id", "created_at")
    list_filter = ("action", "actor_role")
    search_fields = ("actor_username", "action", "target_id")
    readonly_fields = ("created_at",)
