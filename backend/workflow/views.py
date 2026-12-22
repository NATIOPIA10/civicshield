
from django.utils import timezone
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import (
    StaffUserSerializer,
    WorkerProfileUpdateSerializer,
    ApiErrorResponseSerializer,
    ApiMessageResponseSerializer,
)
from accounts.permissions import IsProviderRole, IsWorkerRole
from common.audit import record_audit
from common.utils import validation_error
from .models import Notification, WorkerTask
from .serializers import (
    NotificationSerializer,
    ProviderCreateTaskSerializer,
    WorkerTaskSerializer,
    WorkerUpdateTaskSerializer,
)


# Swagger response serializer for worker dashboard
WorkerDashboardResponseSerializer = inline_serializer(
    name="WorkerDashboardResponse",
    fields={
        "profile": StaffUserSerializer(),
        "stats": inline_serializer(
            name="WorkerDashboardStats",
            fields={
                "assigned": serializers.IntegerField(),
                "pending": serializers.IntegerField(),
                "inProgress": serializers.IntegerField(),
                "completed": serializers.IntegerField(),
                "overdue": serializers.IntegerField(),
            },
        ),
        "tasks": WorkerTaskSerializer(many=True),
        "notifications": NotificationSerializer(many=True),
        "unreadNotificationsCount": serializers.IntegerField(),
    },
)


class ProviderTasksListCreateView(APIView):
    permission_classes = [IsProviderRole]

    @extend_schema(
        responses={200: WorkerTaskSerializer(many=True)},
        description="List tasks belonging to the authenticated provider's organization.",
        tags=["provider - tasks"],
        operation_id="provider_tasks_list",
    )
    def get(self, request):
        qs = (
            WorkerTask.objects.filter(organization=request.user.organization)
            .select_related("organization", "assigned_to", "assigned_by")
        )
        worker_id = request.query_params.get("workerId")
        if worker_id:
            qs = qs.filter(assigned_to_id=worker_id)

        task_status = request.query_params.get("status")
        if task_status in WorkerTask.Status.values:
            qs = qs.filter(status=task_status)

        return Response(WorkerTaskSerializer(qs, many=True).data)

    @extend_schema(
        request=ProviderCreateTaskSerializer,
        responses={
            201: WorkerTaskSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Create and assign a task to a worker in the provider's organization.",
        tags=["provider - tasks"],
        operation_id="provider_tasks_create",
    )
    def post(self, request):
        serializer = ProviderCreateTaskSerializer(
            data=request.data,
            context={"organization": request.user.organization},
        )
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        worker = data["assignedToId"]

        task = WorkerTask.objects.create(
            title=data["title"],
            description=data.get("description", "").strip(),
            report_ref=data.get("reportRef", "").strip(),
            organization=request.user.organization,
            assigned_to=worker,
            assigned_by=request.user,
            priority=data["priority"],
            due_date=data.get("dueDate"),
        )

        Notification.objects.create(
            recipient=worker,
            title=f"New task assigned: {task.title}",
            message=f"You have been assigned '{task.title}' by {request.user.name}.",
            kind="task_assigned",
            related_task=task,
        )

        record_audit(
            request,
            "task_created",
            organization=request.user.organization,
            target_type="task",
            target_id=task.pk,
            details={
                "title": task.title,
                "assignedTo": worker.username,
                "reportRef": task.report_ref,
            },
        )

        return Response(
            WorkerTaskSerializer(task).data,
            status=status.HTTP_201_CREATED,
        )


class WorkerDashboardView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        responses={200: WorkerDashboardResponseSerializer},
        description="Return the authenticated worker's dashboard, task statistics and notifications.",
        tags=["worker - dashboard"],
    )
    def get(self, request):
        tasks = list(
            WorkerTask.objects.filter(assigned_to=request.user)
            .select_related("organization", "assigned_to", "assigned_by")
        )

        now = timezone.now()

        pending = sum(
            1 for t in tasks
            if t.status == WorkerTask.Status.PENDING
        )
        in_progress = sum(
            1 for t in tasks
            if t.status == WorkerTask.Status.IN_PROGRESS
        )
        completed = sum(
            1 for t in tasks
            if t.status == WorkerTask.Status.COMPLETED
        )
        overdue = sum(
            1
            for t in tasks
            if t.status != WorkerTask.Status.COMPLETED
            and t.due_date is not None
            and t.due_date < now
        )

        notifications = list(
            Notification.objects.filter(recipient=request.user)[:20]
        )
        unread_count = Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).count()

        return Response(
            {
                "profile": StaffUserSerializer(request.user).data,
                "stats": {
                    "assigned": len(tasks),
                    "pending": pending,
                    "inProgress": in_progress,
                    "completed": completed,
                    "overdue": overdue,
                },
                "tasks": WorkerTaskSerializer(tasks, many=True).data,
                "notifications": NotificationSerializer(
                    notifications,
                    many=True,
                ).data,
                "unreadNotificationsCount": unread_count,
            }
        )


class WorkerTaskListView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        responses={200: WorkerTaskSerializer(many=True)},
        description="List tasks assigned to the authenticated worker.",
        tags=["worker - tasks"],
    )
    def get(self, request):
        qs = (
            WorkerTask.objects.filter(assigned_to=request.user)
            .select_related("organization", "assigned_to", "assigned_by")
        )

        task_status = request.query_params.get("status")
        if task_status in WorkerTask.Status.values:
            qs = qs.filter(status=task_status)

        if request.query_params.get("overdue") == "true":
            qs = qs.filter(
                status__in=[
                    WorkerTask.Status.PENDING,
                    WorkerTask.Status.IN_PROGRESS,
                ],
                due_date__lt=timezone.now(),
            )

        return Response(WorkerTaskSerializer(qs, many=True).data)


class WorkerTaskDetailView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        request=WorkerUpdateTaskSerializer,
        responses={
            200: WorkerTaskSerializer,
            400: ApiErrorResponseSerializer,
            404: ApiErrorResponseSerializer,
            409: ApiErrorResponseSerializer,
        },
        description="Update the status and completion notes of an assigned task.",
        tags=["worker - tasks"],
    )
    def patch(self, request, task_id: int):
        # Enforce strict worker ownership.
        # Workers cannot view or modify another worker's task.
        task = (
            WorkerTask.objects.select_related(
                "organization",
                "assigned_to",
                "assigned_by",
            )
            .filter(pk=task_id, assigned_to=request.user)
            .first()
        )

        if task is None:
            return Response(
                {
                    "code": "not_found",
                    "message": "Task not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = WorkerUpdateTaskSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        next_status = serializer.validated_data["status"]
        notes = serializer.validated_data.get(
            "completionNotes",
            "",
        ).strip()
        old_status = task.status

        valid_transitions = {
            WorkerTask.Status.PENDING: {WorkerTask.Status.IN_PROGRESS},
            WorkerTask.Status.IN_PROGRESS: {WorkerTask.Status.COMPLETED},
            WorkerTask.Status.COMPLETED: set(),
        }

        if next_status not in valid_transitions.get(old_status, set()):
            return Response(
                {
                    "code": "invalid_transition",
                    "message": "This work-task status transition is not allowed.",
                },
                status=status.HTTP_409_CONFLICT,
            )

        task.status = next_status

        if notes:
            task.completion_notes = notes

        if (
            next_status == WorkerTask.Status.COMPLETED
            and task.completed_at is None
        ):
            task.completed_at = timezone.now()

        task.save()

        record_audit(
            request,
            "task_status_changed",
            organization=request.user.organization,
            target_type="task",
            target_id=task.pk,
            details={
                "from": old_status,
                "to": next_status,
            },
        )

        return Response(WorkerTaskSerializer(task).data)


class WorkerNotificationsView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        responses={200: NotificationSerializer(many=True)},
        description="List notifications for the authenticated worker.",
        tags=["worker - notifications"],
    )
    def get(self, request):
        qs = Notification.objects.filter(
            recipient=request.user,
        )[:30]

        return Response(NotificationSerializer(qs, many=True).data)


class WorkerNotificationReadView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        request=None,
        responses={
            200: NotificationSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Mark a specific notification as read.",
        tags=["worker - notifications"],
        operation_id="worker_notification_mark_read",
    )
    def post(self, request, notification_id: int):
        notif = Notification.objects.filter(
            pk=notification_id,
            recipient=request.user,
        ).first()

        if notif is None:
            return Response(
                {
                    "code": "not_found",
                    "message": "Notification not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        notif.is_read = True
        notif.save(update_fields=["is_read"])

        return Response(NotificationSerializer(notif).data)


class WorkerNotificationsReadAllView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        request=None,
        responses={200: ApiMessageResponseSerializer},
        description="Mark all notifications belonging to the authenticated worker as read.",
        tags=["worker - notifications"],
        operation_id="worker_notifications_mark_all_read",
    )
    def post(self, request):
        Notification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).update(is_read=True)

        return Response(
            {"message": "All notifications marked as read."}
        )


class WorkerProfileView(APIView):
    permission_classes = [IsWorkerRole]

    @extend_schema(
        responses={200: StaffUserSerializer},
        description="Retrieve the authenticated worker's profile.",
        tags=["worker - profile"],
    )
    def get(self, request):
        return Response(StaffUserSerializer(request.user).data)

    @extend_schema(
        request=WorkerProfileUpdateSerializer,
        responses={
            200: StaffUserSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Update the authenticated worker's profile.",
        tags=["worker - profile"],
    )
    def patch(self, request):
        serializer = WorkerProfileUpdateSerializer(
            data=request.data,
            partial=True,
            context={"user_id": request.user.pk},
        )

        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        changed: list[str] = []

        if "phone" in data:
            request.user.phone = data["phone"].strip()
            changed.append("phone")

        if "email" in data:
            request.user.email = data["email"]
            changed.append("email")

        if "availability" in data:
            request.user.availability = data["availability"]
            changed.append("availability")

        if changed:
            request.user.save(
                update_fields=[*changed, "updated_at"]
            )

            record_audit(
                request,
                "worker_profile_updated",
                organization=request.user.organization,
                target_type="user",
                target_id=request.user.pk,
                details={"fields": changed},
            )

        return Response(StaffUserSerializer(request.user).data)
