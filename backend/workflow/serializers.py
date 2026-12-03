from rest_framework import serializers
from accounts.models import User
from .models import Notification, WorkerTask


class WorkerTaskSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    reportRef = serializers.CharField(source="report_ref", read_only=True)
    orgId = serializers.SerializerMethodField()
    organizationName = serializers.SerializerMethodField()
    assignedToId = serializers.SerializerMethodField()
    assignedToName = serializers.SerializerMethodField()
    assignedToUsername = serializers.SerializerMethodField()
    assignedByName = serializers.SerializerMethodField()
    dueDate = serializers.DateTimeField(source="due_date", read_only=True)
    completedAt = serializers.DateTimeField(source="completed_at", read_only=True)
    completionNotes = serializers.CharField(source="completion_notes", read_only=True)
    isOverdue = serializers.BooleanField(source="is_overdue", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    updatedAt = serializers.DateTimeField(source="updated_at", read_only=True)

    class Meta:
        model = WorkerTask
        fields = [
            "id",
            "title",
            "description",
            "reportRef",
            "orgId",
            "organizationName",
            "assignedToId",
            "assignedToName",
            "assignedToUsername",
            "assignedByName",
            "status",
            "priority",
            "dueDate",
            "completedAt",
            "completionNotes",
            "isOverdue",
            "createdAt",
            "updatedAt",
        ]

    def get_id(self, obj: WorkerTask) -> str:
        return str(obj.pk)

    def get_orgId(self, obj: WorkerTask) -> str:
        return str(obj.organization_id)

    def get_organizationName(self, obj: WorkerTask) -> str:
        return obj.organization.name if obj.organization_id else ""

    def get_assignedToId(self, obj: WorkerTask) -> str:
        return str(obj.assigned_to_id)

    def get_assignedToName(self, obj: WorkerTask) -> str:
        return obj.assigned_to.name if obj.assigned_to_id else ""

    def get_assignedToUsername(self, obj: WorkerTask) -> str:
        return obj.assigned_to.username if obj.assigned_to_id else ""

    def get_assignedByName(self, obj: WorkerTask) -> str | None:
        return obj.assigned_by.name if obj.assigned_by_id and obj.assigned_by else None


class ProviderCreateTaskSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    reportRef = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    assignedToId = serializers.CharField()
    priority = serializers.ChoiceField(choices=WorkerTask.Priority.choices, default=WorkerTask.Priority.MEDIUM)
    dueDate = serializers.DateTimeField(required=False, allow_null=True, default=None)

    def validate_title(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter a task title.")
        return clean

    def validate_assignedToId(self, value: str) -> User:
        org = self.context["organization"]
        try:
            worker = User.objects.get(
                pk=int(value),
                role=User.Role.WORKER,
                organization=org,
            )
        except (ValueError, User.DoesNotExist):
            raise serializers.ValidationError("Worker not found in your organization.")
        if not worker.is_active:
            raise serializers.ValidationError("Cannot assign a task to an inactive worker.")
        return worker


class WorkerUpdateTaskSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=WorkerTask.Status.choices)
    completionNotes = serializers.CharField(required=False, allow_blank=True, default="")


class NotificationSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    relatedTaskId = serializers.SerializerMethodField()
    isRead = serializers.BooleanField(source="is_read", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "title",
            "message",
            "kind",
            "relatedTaskId",
            "isRead",
            "createdAt",
        ]

    def get_id(self, obj: Notification) -> str:
        return str(obj.pk)

    def get_relatedTaskId(self, obj: Notification) -> str | None:
        return str(obj.related_task_id) if obj.related_task_id is not None else None
