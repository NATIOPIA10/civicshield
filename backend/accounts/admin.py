from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import PasswordResetRequest, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "name", "email", "role", "organization", "position", "is_active")
    list_filter = ("role", "is_active", "organization")
    search_fields = ("username", "name", "email", "position")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("CivicShield", {"fields": ("name", "role", "organization", "phone", "position", "must_change_password")}),
    )


@admin.register(PasswordResetRequest)
class PasswordResetRequestAdmin(admin.ModelAdmin):
    list_display = ("identifier", "user", "status", "created_at", "resolved_by", "resolved_at")
    list_filter = ("status",)
    search_fields = ("identifier", "user__username", "user__name")
