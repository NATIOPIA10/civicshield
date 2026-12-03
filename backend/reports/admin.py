from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import AuditLog, Evidence, Feedback, InternalNote, KnowledgeSource, Notification, Organization, PublicAnnouncement, Report, ServiceCategory, StatusHistory, User, WorkOrder, WorkProgress


@admin.register(User)
class CivicUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("CivicShield access", {"fields": ("role", "organization")}),)
    list_display = ("username", "first_name", "last_name", "role", "organization", "is_active")


for model in (AuditLog, Evidence, Feedback, InternalNote, KnowledgeSource, Notification, Organization, PublicAnnouncement, Report, ServiceCategory, StatusHistory, WorkOrder, WorkProgress):
    admin.site.register(model)
