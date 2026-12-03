from django.urls import path
from .views import (
    ProviderTasksListCreateView,
    WorkerDashboardView,
    WorkerNotificationReadView,
    WorkerNotificationsReadAllView,
    WorkerNotificationsView,
    WorkerProfileView,
    WorkerTaskDetailView,
    WorkerTaskListView,
)

urlpatterns = [
    path("provider/tasks", ProviderTasksListCreateView.as_view(), name="provider-tasks"),
    path("worker/dashboard", WorkerDashboardView.as_view(), name="worker-dashboard"),
    path("worker/tasks", WorkerTaskListView.as_view(), name="worker-tasks"),
    path("worker/tasks/<int:task_id>", WorkerTaskDetailView.as_view(), name="worker-task-detail"),
    path("worker/notifications", WorkerNotificationsView.as_view(), name="worker-notifications"),
    path("worker/notifications/read-all", WorkerNotificationsReadAllView.as_view(), name="worker-notifications-read-all"),
    path("worker/notifications/<int:notification_id>/read", WorkerNotificationReadView.as_view(), name="worker-notification-read"),
    path("worker/profile", WorkerProfileView.as_view(), name="worker-profile"),
]
