from django.contrib import admin
from .models import Notification, WorkerTask


@admin.register(WorkerTask)
class WorkerTaskAdmin(admin.ModelAdmin):
    list_display = ("title", "organization", "assigned_to", "status", "priority", "due_date")
    list_filter = ("status", "priority", "organization")
    search_fields = ("title", "report_ref", "assigned_to__username", "assigned_to__name")


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "recipient", "kind", "is_read", "created_at")
    list_filter = ("kind", "is_read")
    search_fields = ("title", "recipient__username")
