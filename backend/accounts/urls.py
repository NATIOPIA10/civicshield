from django.urls import path
from .views import (
    AdminAuditLogsView,
    AdminOrganizationWorkersView,
    AdminPasswordResetDismissView,
    AdminPasswordResetListView,
    AdminResetUserPasswordView,
    AdminUserDetailView,
    AdminUsersListCreateView,
    AdminWorkerDetailView,
    AdminWorkerSummaryView,
    AdminWorkersListView,
    ChangeOwnPasswordView,
    ForgotPasswordView,
    ProviderPasswordResetListView,
    ProviderWorkerDetailView,
    ProviderWorkerResetPasswordView,
    ProviderWorkersListCreateView,
    StaffLoginView,
    StaffLogoutView,
    StaffMeView,
    StaffRefreshView,
)

urlpatterns = [
    # Authentication
    path("auth/login", StaffLoginView.as_view(), name="auth-login"),
    path("auth/refresh", StaffRefreshView.as_view(), name="auth-refresh"),
    path("auth/logout", StaffLogoutView.as_view(), name="auth-logout"),
    path("auth/me", StaffMeView.as_view(), name="auth-me"),
    path("auth/change-password", ChangeOwnPasswordView.as_view(), name="auth-change-password"),
    path("auth/forgot-password", ForgotPasswordView.as_view(), name="auth-forgot-password"),
    # Admin user & worker monitoring
    path("admin/users", AdminUsersListCreateView.as_view(), name="admin-users"),
    path("admin/users/<int:user_id>", AdminUserDetailView.as_view(), name="admin-user-detail"),
    path("admin/users/<int:user_id>/reset-password", AdminResetUserPasswordView.as_view(), name="admin-user-reset-password"),
    path("admin/workers/summary", AdminWorkerSummaryView.as_view(), name="admin-workers-summary"),
    path("admin/workers", AdminWorkersListView.as_view(), name="admin-workers"),
    path("admin/workers/<int:worker_id>", AdminWorkerDetailView.as_view(), name="admin-worker-detail"),
    path("admin/organizations/<int:org_id>/workers", AdminOrganizationWorkersView.as_view(), name="admin-org-workers"),
    path("admin/password-resets", AdminPasswordResetListView.as_view(), name="admin-password-resets"),
    path("admin/password-resets/<int:reset_id>/dismiss", AdminPasswordResetDismissView.as_view(), name="admin-password-reset-dismiss"),
    path("admin/audit-logs", AdminAuditLogsView.as_view(), name="admin-audit-logs"),
    # Service provider worker management (org-isolated)
    path("provider/workers", ProviderWorkersListCreateView.as_view(), name="provider-workers"),
    path("provider/workers/<int:worker_id>", ProviderWorkerDetailView.as_view(), name="provider-worker-detail"),
    path("provider/workers/<int:worker_id>/reset-password", ProviderWorkerResetPasswordView.as_view(), name="provider-worker-reset-password"),
    path("provider/password-resets", ProviderPasswordResetListView.as_view(), name="provider-password-resets"),
]
