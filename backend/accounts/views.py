from django.db.models import Count, Q
from django.utils import timezone

from drf_spectacular.utils import extend_schema, inline_serializer

from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from common.audit import record_audit
from common.models import AuditLog
from common.serializers import AuditLogSerializer
from common.utils import paginate_queryset, validation_error
from organizations.models import Organization
from workflow.models import Notification, WorkerTask
from workflow.serializers import WorkerTaskSerializer

from .models import PasswordResetRequest, User
from .permissions import IsActiveStaff, IsAdminRole, IsProviderRole
from .serializers import (
    AdminCreateStaffSerializer,
    AdminUpdateStaffSerializer,
    AdminWorkerSummaryResponseSerializer,
    ApiErrorResponseSerializer,
    ApiMessageResponseSerializer,
    ApiTokenResponseSerializer,
    ChangeOwnPasswordResponseSerializer,
    ChangeOwnPasswordSerializer,
    ForgotPasswordSerializer,
    PaginatedWorkerResponseSerializer,
    PasswordResetRequestSerializer,
    ProviderCreateWorkerSerializer,
    ProviderUpdateWorkerSerializer,
    ResetPasswordSerializer,
    StaffLoginSerializer,
    StaffRefreshRequestSerializer,
    StaffUserSerializer,
    WorkerWithStatsSerializer,
    WorkerTaskDetailResponseSerializer,
)

AdminOrganizationWorkersResponseSerializer = inline_serializer(
    name="AdminOrganizationWorkersResponse",
    fields={
        "organization": inline_serializer(
            name="AdminOrganizationBrief",
            fields={
                "id": serializers.CharField(),
                "name": serializers.CharField(),
                "category": serializers.CharField(),
            },
        ),
        "count": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "totalPages": serializers.IntegerField(),
        "results": WorkerWithStatsSerializer(many=True),
    },
)

PaginatedAuditLogResponseSerializer = inline_serializer(
    name="PaginatedAuditLogResponse",
    fields={
        "count": serializers.IntegerField(),
        "page": serializers.IntegerField(),
        "pageSize": serializers.IntegerField(),
        "totalPages": serializers.IntegerField(),
        "results": AuditLogSerializer(many=True),
    },
)

REFRESH_COOKIE_NAME = "civicshield_refresh"


def worker_stats_queryset():
    now = timezone.now()
    return (
        User.objects.filter(role=User.Role.WORKER)
        .select_related("organization")
        .annotate(
            assignedTasksCount=Count("assigned_tasks", distinct=True),
            pendingTasksCount=Count(
                "assigned_tasks",
                filter=Q(assigned_tasks__status=WorkerTask.Status.PENDING),
                distinct=True,
            ),
            inProgressTasksCount=Count(
                "assigned_tasks",
                filter=Q(assigned_tasks__status=WorkerTask.Status.IN_PROGRESS),
                distinct=True,
            ),
            completedTasksCount=Count(
                "assigned_tasks",
                filter=Q(assigned_tasks__status=WorkerTask.Status.COMPLETED),
                distinct=True,
            ),
            overdueTasksCount=Count(
                "assigned_tasks",
                filter=Q(
                    assigned_tasks__status__in=[
                        WorkerTask.Status.PENDING,
                        WorkerTask.Status.IN_PROGRESS,
                    ],
                    assigned_tasks__due_date__lt=now,
                ),
                distinct=True,
            ),
        )
    )


def _set_refresh_cookie(response: Response, refresh_token: str, remember_me: bool) -> None:
    response.set_cookie(
        REFRESH_COOKIE_NAME,
        refresh_token,
        httponly=True,
        samesite="Lax",
        secure=False,
        max_age=7 * 24 * 60 * 60 if remember_me else None,
        path="/api/auth/",
    )


class StaffLoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        request=StaffLoginSerializer,
        responses={
            200: ApiTokenResponseSerializer,
            401: ApiErrorResponseSerializer,
        },
        description="Authenticate staff using username or email and password.",
        tags=["authentication"],
    )
    def post(self, request):
        serializer = StaffLoginSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        auth_error = serializer.validated_data.get("auth_error")
        user = serializer.validated_data.get("user")
        identifier = serializer.validated_data.get("identifier", "")
        remember_me = bool(serializer.validated_data.get("rememberMe", False))

        if auth_error or user is None:
            record_audit(
                request,
                "login_failed",
                actor=user,
                target_type="user",
                target_id=user.pk if user else "",
                details={"identifier": identifier, "reason": auth_error or "invalid_credentials"},
            )
            return Response(
                {"code": "authentication_failed", "message": auth_error},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        refresh = RefreshToken.for_user(user)
        refresh["remember_me"] = remember_me
        user.last_login = timezone.now()
        user.save(update_fields=["last_login"])

        record_audit(
            request,
            "login_success",
            actor=user,
            organization=user.organization,
            target_type="user",
            target_id=user.pk,
            details={"rememberMe": remember_me},
        )

        response = Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "user": StaffUserSerializer(user).data,
                "rememberMe": remember_me,
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(response, str(refresh), remember_me)
        return response


class StaffRefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        request=StaffRefreshRequestSerializer,
        responses={
            200: ApiTokenResponseSerializer,
            401: ApiErrorResponseSerializer,
        },
        description="Refresh staff access and refresh tokens.",
        tags=["authentication"],
    )
    def post(self, request):
        token_str = (request.data.get("refresh") or request.COOKIES.get(REFRESH_COOKIE_NAME) or "").strip()
        if not token_str:
            return Response(
                {"code": "token_missing", "message": "Refresh token is required."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        try:
            old_token = RefreshToken(token_str)
            remember_me = bool(old_token.get("remember_me", False))
            user_id = old_token.get("user_id")
            user = User.objects.select_related("organization").filter(pk=user_id).first()
            if user is None or not user.is_active:
                return Response(
                    {"code": "token_invalid", "message": "Session is no longer valid."},
                    status=status.HTTP_401_UNAUTHORIZED,
                )
            old_token.blacklist()
            new_refresh = RefreshToken.for_user(user)
            new_refresh["remember_me"] = remember_me
        except TokenError:
            return Response(
                {"code": "token_expired", "message": "Session has expired. Please sign in again."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        response = Response(
            {
                "access": str(new_refresh.access_token),
                "refresh": str(new_refresh),
                "user": StaffUserSerializer(user).data,
                "rememberMe": remember_me,
            },
            status=status.HTTP_200_OK,
        )
        _set_refresh_cookie(response, str(new_refresh), remember_me)
        return response


class StaffLogoutView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        request=StaffRefreshRequestSerializer,
        responses={200: ApiMessageResponseSerializer},
        description="Sign out staff and invalidate the supplied refresh token.",
        tags=["authentication"],
    )

    def post(self, request):
        token_str = (request.data.get("refresh") or request.COOKIES.get(REFRESH_COOKIE_NAME) or "").strip()
        if token_str:
            try:
                RefreshToken(token_str).blacklist()
            except TokenError:
                pass

        if request.user and request.user.is_authenticated:
            record_audit(
                request,
                "logout",
                actor=request.user,
                organization=request.user.organization,
                target_type="user",
                target_id=request.user.pk,
            )

        response = Response({"message": "Signed out."}, status=status.HTTP_200_OK)
        response.delete_cookie(REFRESH_COOKIE_NAME, path="/api/auth/")
        return response


class StaffMeView(APIView):
    permission_classes = [IsActiveStaff]

    @extend_schema(
        responses={200: StaffUserSerializer},
        description="Return the authenticated staff user's profile.",
        tags=["authentication"],
    )

    def get(self, request):
        return Response(StaffUserSerializer(request.user).data)


class ChangeOwnPasswordView(APIView):
    permission_classes = [IsActiveStaff]

    @extend_schema(
        request=ChangeOwnPasswordSerializer,
        responses={
            200: ChangeOwnPasswordResponseSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Change the authenticated staff user's password.",
        tags=["authentication"],
    )
    def post(self, request):
        serializer = ChangeOwnPasswordSerializer(data=request.data, context={"user": request.user})
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        if not request.user.check_password(serializer.validated_data["currentPassword"]):
            return validation_error({"currentPassword": "Current password is incorrect."})

        request.user.set_password(serializer.validated_data["newPassword"])
        request.user.must_change_password = False
        request.user.save(update_fields=["password", "must_change_password", "updated_at"])

        record_audit(
            request,
            "password_changed",
            actor=request.user,
            organization=request.user.organization,
            target_type="user",
            target_id=request.user.pk,
        )
        return Response({"message": "Password updated.", "user": StaffUserSerializer(request.user).data})


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        request=ForgotPasswordSerializer,
        responses={200: ApiMessageResponseSerializer},
        description="Submit a staff password reset request.",
        tags=["authentication"],
    )
    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        identifier = serializer.validated_data["identifier"]
        reason = serializer.validated_data.get("reason", "").strip()
        user = (
            User.objects.select_related("organization")
            .filter(Q(username__iexact=identifier) | (Q(email__iexact=identifier) & ~Q(email="")))
            .first()
        )
        reset_req = PasswordResetRequest.objects.create(
            user=user,
            identifier=identifier,
            reason=reason,
        )
        record_audit(
            request,
            "password_reset_requested",
            actor=user,
            organization=user.organization if user else None,
            target_type="password_reset_request",
            target_id=reset_req.pk,
            details={"identifier": identifier, "matchedUser": bool(user)},
        )
        return Response(
            {
                "message": "If a matching staff account exists, a password reset request has been sent to your administrator."
            },
            status=status.HTTP_200_OK,
        )


# ---------------- Administrator Staff & Worker Monitoring ----------------


class AdminUsersListCreateView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: StaffUserSerializer(many=True)},
        description="List staff accounts. Results can be filtered by role and organization.",
        tags=["admin - users"],
    )
    def get(self, request):
        qs = User.objects.select_related("organization").order_by("name", "username")
        role = request.query_params.get("role")
        if role in User.Role.values:
            qs = qs.filter(role=role)
        org_id = request.query_params.get("orgId")
        if org_id:
            qs = qs.filter(organization_id=org_id)
        return Response(StaffUserSerializer(qs, many=True).data)

    @extend_schema(
        request=AdminCreateStaffSerializer,
        responses={
            201: StaffUserSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Create a new staff account.",
        tags=["admin - users"],
    )
    def post(self, request):
        serializer = AdminCreateStaffSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        user = User.objects.create_user(
            username=data["username"],
            password=data["password"],
            email=data.get("email", ""),
            name=data["name"],
            role=data["role"],
            organization=data["organization"],
            phone=data.get("phone", "").strip(),
            position=data.get("position", "").strip(),
            must_change_password=data["role"] == User.Role.WORKER,
        )
        record_audit(
            request,
            "staff_account_created",
            organization=user.organization,
            target_type="user",
            target_id=user.pk,
            details={"username": user.username, "role": user.role},
        )
        return Response(StaffUserSerializer(user).data, status=status.HTTP_201_CREATED)


class AdminUserDetailView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        request=AdminUpdateStaffSerializer,
        responses={
            200: StaffUserSerializer,
            400: ApiErrorResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Update an existing staff account.",
        tags=["admin - users"],
    )
    def patch(self, request, user_id: int):
        target = User.objects.select_related("organization").filter(pk=user_id).first()
        if target is None:
            return Response({"code": "not_found", "message": "User not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = AdminUpdateStaffSerializer(
            data=request.data,
            partial=True,
            context={"user_id": target.pk},
        )
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        if "isActive" in data and not data["isActive"] and target.pk == request.user.pk:
            return validation_error({"isActive": "You cannot deactivate your own administrator account."})

        changed_fields: list[str] = []
        was_active = target.is_active
        if "name" in data:
            target.name = data["name"]
            changed_fields.append("name")
        if "email" in data:
            target.email = data["email"]
            changed_fields.append("email")
        if "phone" in data:
            target.phone = data["phone"].strip()
            changed_fields.append("phone")
        if "position" in data:
            target.position = data["position"].strip()
            changed_fields.append("position")
        if "isActive" in data:
            target.is_active = data["isActive"]
            changed_fields.append("is_active")

        if changed_fields:
            target.save(update_fields=[*changed_fields, "updated_at"])

        action = "staff_account_updated"
        if "isActive" in data and data["isActive"] != was_active:
            action = "staff_account_activated" if target.is_active else "staff_account_deactivated"

        record_audit(
            request,
            action,
            organization=target.organization,
            target_type="user",
            target_id=target.pk,
            details={"username": target.username, "role": target.role, "isActive": target.is_active},
        )
        return Response(StaffUserSerializer(target).data)


class AdminResetUserPasswordView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        request=ResetPasswordSerializer,
        responses={
            200: ApiMessageResponseSerializer,
            400: ApiErrorResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Reset a staff user's password.",
        tags=["admin - users"],
    )
    def post(self, request, user_id: int):
        target = User.objects.select_related("organization").filter(pk=user_id).first()
        if target is None:
            return Response({"code": "not_found", "message": "User not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ResetPasswordSerializer(data=request.data, context={"target_user": target})
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        target.set_password(serializer.validated_data["newPassword"])
        target.must_change_password = True
        target.save(update_fields=["password", "must_change_password", "updated_at"])

        PasswordResetRequest.objects.filter(
            user=target,
            status=PasswordResetRequest.Status.PENDING,
        ).update(
            status=PasswordResetRequest.Status.RESOLVED,
            resolved_by=request.user,
            resolved_at=timezone.now(),
        )

        record_audit(
            request,
            "password_reset_by_admin",
            organization=target.organization,
            target_type="user",
            target_id=target.pk,
            details={"username": target.username, "role": target.role},
        )
        return Response({"message": f"Password reset for {target.username}."})


class AdminWorkerSummaryView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: AdminWorkerSummaryResponseSerializer},
        description="Return worker and organization statistics for administrators.",
        tags=["admin - workers"],
    )
    def get(self, request):
        workers = User.objects.filter(role=User.Role.WORKER)
        orgs = (
            Organization.objects.all()
            .order_by("name")
            .annotate(
                totalWorkers=Count("staff_users", filter=Q(staff_users__role=User.Role.WORKER), distinct=True),
                activeWorkers=Count(
                    "staff_users",
                    filter=Q(staff_users__role=User.Role.WORKER, staff_users__is_active=True),
                    distinct=True,
                ),
                inactiveWorkers=Count(
                    "staff_users",
                    filter=Q(staff_users__role=User.Role.WORKER, staff_users__is_active=False),
                    distinct=True,
                ),
                workersWithAssignedTasks=Count(
                    "staff_users",
                    filter=Q(
                        staff_users__role=User.Role.WORKER,
                        staff_users__assigned_tasks__isnull=False,
                    ),
                    distinct=True,
                ),
                workersWithCompletedTasks=Count(
                    "staff_users",
                    filter=Q(
                        staff_users__role=User.Role.WORKER,
                        staff_users__assigned_tasks__status=WorkerTask.Status.COMPLETED,
                    ),
                    distinct=True,
                ),
            )
        )

        providers = [
            {
                "orgId": str(o.pk),
                "organizationName": o.name,
                "category": o.category,
                "totalWorkers": o.totalWorkers,
                "activeWorkers": o.activeWorkers,
                "inactiveWorkers": o.inactiveWorkers,
                "workersWithAssignedTasks": o.workersWithAssignedTasks,
                "workersWithCompletedTasks": o.workersWithCompletedTasks,
            }
            for o in orgs
        ]

        return Response(
            {
                "totalOrganizations": orgs.count(),
                "totalWorkers": workers.count(),
                "activeWorkers": workers.filter(is_active=True).count(),
                "inactiveWorkers": workers.filter(is_active=False).count(),
                "workersWithAssignedTasks": workers.filter(assigned_tasks__isnull=False).distinct().count(),
                "workersWithCompletedTasks": workers.filter(
                    assigned_tasks__status=WorkerTask.Status.COMPLETED
                )
                .distinct()
                .count(),
                "providers": providers,
            }
        )


def _filter_workers_queryset(request, base_qs):
    q = (request.query_params.get("q") or "").strip()
    if q:
        base_qs = base_qs.filter(
            Q(name__icontains=q)
            | Q(username__icontains=q)
            | Q(email__icontains=q)
            | Q(phone__icontains=q)
            | Q(position__icontains=q)
        )
    status_filter = request.query_params.get("status")
    if status_filter == "active":
        base_qs = base_qs.filter(is_active=True)
    elif status_filter == "inactive":
        base_qs = base_qs.filter(is_active=False)

    org_id = request.query_params.get("orgId")
    if org_id and org_id != "all":
        base_qs = base_qs.filter(organization_id=org_id)

    task_filter = request.query_params.get("taskFilter")
    if task_filter == "with_assigned":
        base_qs = base_qs.filter(assignedTasksCount__gt=0)
    elif task_filter == "with_completed":
        base_qs = base_qs.filter(completedTasksCount__gt=0)

    return base_qs.order_by("name", "username")


class AdminWorkersListView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: PaginatedWorkerResponseSerializer},
        description="List and filter workers with task statistics.",
        tags=["admin - workers"],
        operation_id="admin_workers_list",
    )
    def get(self, request):

        qs = _filter_workers_queryset(request, worker_stats_queryset())
        items, meta = paginate_queryset(qs, request)
        return Response(
            {
                **meta,
                "results": WorkerWithStatsSerializer(items, many=True).data,
            }
        )


class AdminWorkerDetailView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={
            200: WorkerTaskDetailResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Retrieve a worker's profile and assigned tasks.",
        tags=["admin - workers"],
        operation_id="admin_worker_retrieve",
    )
    def get(self, request, worker_id: int):

        worker = worker_stats_queryset().filter(pk=worker_id).first()
        if worker is None:
            return Response({"code": "not_found", "message": "Worker not found."}, status=status.HTTP_404_NOT_FOUND)

        tasks = WorkerTask.objects.filter(assigned_to=worker).select_related("organization", "assigned_to", "assigned_by")
        return Response(
            {
                "worker": WorkerWithStatsSerializer(worker).data,
                "tasks": WorkerTaskSerializer(tasks, many=True).data,
            }
        )


class AdminOrganizationWorkersView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={
            200: AdminOrganizationWorkersResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="List workers belonging to a specific organization.",
        tags=["admin - workers"],
    )
    def get(self, request, org_id: int):

        org = Organization.objects.filter(pk=org_id).first()
        if org is None:
            return Response({"code": "not_found", "message": "Organization not found."}, status=status.HTTP_404_NOT_FOUND)

        qs = _filter_workers_queryset(
            request,
            worker_stats_queryset().filter(organization=org),
        )
        items, meta = paginate_queryset(qs, request)
        return Response(
            {
                "organization": {
                    "id": str(org.pk),
                    "name": org.name,
                    "category": org.category,
                },
                **meta,
                "results": WorkerWithStatsSerializer(items, many=True).data,
            }
        )


class AdminPasswordResetListView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: PasswordResetRequestSerializer(many=True)},
        description="List staff password reset requests.",
        tags=["admin - password resets"],
        operation_id="admin_password_reset_list",
    )
    def get(self, request):
        qs = PasswordResetRequest.objects.select_related(
            "user",
            "resolved_by",
        )
        status_filter = request.query_params.get("status")

        if status_filter in PasswordResetRequest.Status.values:
            qs = qs.filter(status=status_filter)

        return Response(
            PasswordResetRequestSerializer(qs[:50], many=True).data
        )


class AdminPasswordResetDismissView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        request=None,
        responses={
            200: PasswordResetRequestSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Dismiss a password reset request.",
        tags=["admin - password resets"],
        operation_id="admin_password_reset_dismiss",
    )
    def post(self, request, reset_id: int):
        req = PasswordResetRequest.objects.filter(pk=reset_id).first()

        if req is None:
            return Response(
                {
                    "code": "not_found",
                    "message": "Reset request not found.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        req.status = PasswordResetRequest.Status.DISMISSED
        req.resolved_by = request.user
        req.resolved_at = timezone.now()
        req.save(
            update_fields=[
                "status",
                "resolved_by",
                "resolved_at",
            ]
        )

        return Response(PasswordResetRequestSerializer(req).data)

class AdminAuditLogsView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: PaginatedAuditLogResponseSerializer},
        description="List paginated audit logs. Results can be filtered by action.",
        tags=["admin - audit logs"],
    )
    def get(self, request):
        qs = AuditLog.objects.select_related("organization")
        action = request.query_params.get("action")
        if action:
            qs = qs.filter(action=action)
        items, meta = paginate_queryset(qs, request, default_page_size=25)
        return Response({**meta, "results": AuditLogSerializer(items, many=True).data})


# ---------------- Service Provider Worker Management (Org-Isolated) ----------------


class ProviderWorkersListCreateView(APIView):
    permission_classes = [IsProviderRole]

    @extend_schema(
        responses={200: WorkerWithStatsSerializer(many=True)},
        description="List workers belonging to the authenticated provider's organization.",
        tags=["provider - workers"],
    )
    def get(self, request):
        qs = worker_stats_queryset().filter(organization=request.user.organization)
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(username__icontains=q)
                | Q(position__icontains=q)
                | Q(email__icontains=q)
                | Q(phone__icontains=q)
            )
        status_filter = request.query_params.get("status")
        if status_filter == "active":
            qs = qs.filter(is_active=True)
        elif status_filter == "inactive":
            qs = qs.filter(is_active=False)

        qs = qs.order_by("name", "username")
        return Response(WorkerWithStatsSerializer(qs, many=True).data)

    @extend_schema(
        request=ProviderCreateWorkerSerializer,
        responses={
            201: WorkerWithStatsSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Create a worker in the authenticated provider's organization.",
        tags=["provider - workers"],
    )
    def post(self, request):
        serializer = ProviderCreateWorkerSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        worker = User.objects.create_user(
            username=data["username"],
            password=data["password"],
            email=data.get("email", ""),
            name=data["name"],
            role=User.Role.WORKER,
            organization=request.user.organization,
            phone=data.get("phone", "").strip(),
            position=data["position"],
            must_change_password=True,
        )
        Notification.objects.create(
            recipient=worker,
            title="Welcome to CivicShield",
            message=f"Your worker account for {request.user.organization.name} has been created. Please update your temporary password.",
            kind="account_notice",
        )
        record_audit(
            request,
            "worker_created",
            organization=request.user.organization,
            target_type="user",
            target_id=worker.pk,
            details={"username": worker.username, "position": worker.position},
        )
        created = worker_stats_queryset().get(pk=worker.pk)
        return Response(WorkerWithStatsSerializer(created).data, status=status.HTTP_201_CREATED)


class ProviderWorkerDetailView(APIView):
    permission_classes = [IsProviderRole]

    def _get_org_worker(self, request, worker_id: int):
        return (
            worker_stats_queryset()
            .filter(pk=worker_id, organization=request.user.organization)
            .first()
        )

    @extend_schema(
        responses={
            200: WorkerTaskDetailResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Retrieve a worker's profile and assigned tasks within the provider's organization.",
        tags=["provider - workers"],
    )
    def get(self, request, worker_id: int):
        worker = self._get_org_worker(request, worker_id)
        if worker is None:
            return Response({"code": "not_found", "message": "Worker not found."}, status=status.HTTP_404_NOT_FOUND)

        tasks = WorkerTask.objects.filter(
            assigned_to=worker,
            organization=request.user.organization,
        ).select_related("organization", "assigned_to", "assigned_by")
        return Response(
            {
                "worker": WorkerWithStatsSerializer(worker).data,
                "tasks": WorkerTaskSerializer(tasks, many=True).data,
            }
        )

    @extend_schema(
        request=ProviderUpdateWorkerSerializer,
        responses={
            200: WorkerWithStatsSerializer,
            400: ApiErrorResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Update a worker within the authenticated provider's organization.",
        tags=["provider - workers"],
    )
    def patch(self, request, worker_id: int):
        worker = User.objects.filter(
            pk=worker_id,
            role=User.Role.WORKER,
            organization=request.user.organization,
        ).first()
        if worker is None:
            return Response({"code": "not_found", "message": "Worker not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProviderUpdateWorkerSerializer(
            data=request.data,
            partial=True,
            context={"user_id": worker.pk},
        )
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        data = serializer.validated_data
        was_active = worker.is_active
        changed: list[str] = []
        if "name" in data:
            worker.name = data["name"]
            changed.append("name")
        if "email" in data:
            worker.email = data["email"]
            changed.append("email")
        if "phone" in data:
            worker.phone = data["phone"].strip()
            changed.append("phone")
        if "position" in data:
            worker.position = data["position"]
            changed.append("position")
        if "availability" in data:
            worker.availability = data["availability"]
            changed.append("availability")
        if "shift" in data:
            worker.shift = data["shift"].strip()
            changed.append("shift")
        if "kebele" in data:
            worker.kebele = data["kebele"].strip()
            changed.append("kebele")
        if "isActive" in data:
            worker.is_active = data["isActive"]
            changed.append("is_active")

        if changed:
            worker.save(update_fields=[*changed, "updated_at"])

        action = "worker_updated"
        if "isActive" in data and data["isActive"] != was_active:
            action = "worker_activated" if worker.is_active else "worker_deactivated"

        record_audit(
            request,
            action,
            organization=request.user.organization,
            target_type="user",
            target_id=worker.pk,
            details={"username": worker.username, "isActive": worker.is_active},
        )
        updated = worker_stats_queryset().get(pk=worker.pk)
        return Response(WorkerWithStatsSerializer(updated).data)


class ProviderWorkerResetPasswordView(APIView):
    permission_classes = [IsProviderRole]

    @extend_schema(
        request=ResetPasswordSerializer,
        responses={
            200: ApiMessageResponseSerializer,
            400: ApiErrorResponseSerializer,
            404: ApiErrorResponseSerializer,
        },
        description="Reset a worker's password within the authenticated provider's organization.",
        tags=["provider - workers"],
    )
    def post(self, request, worker_id: int):
        worker = User.objects.filter(
            pk=worker_id,
            role=User.Role.WORKER,
            organization=request.user.organization,
        ).first()
        if worker is None:
            return Response({"code": "not_found", "message": "Worker not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ResetPasswordSerializer(data=request.data, context={"target_user": worker})
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        worker.set_password(serializer.validated_data["newPassword"])
        worker.must_change_password = True
        worker.save(update_fields=["password", "must_change_password", "updated_at"])

        PasswordResetRequest.objects.filter(
            user=worker,
            status=PasswordResetRequest.Status.PENDING,
        ).update(
            status=PasswordResetRequest.Status.RESOLVED,
            resolved_by=request.user,
            resolved_at=timezone.now(),
        )

        Notification.objects.create(
            recipient=worker,
            title="Password reset",
            message="Your service provider reset your password. Please sign in and set a new personal password.",
            kind="account_notice",
        )
        record_audit(
            request,
            "password_reset_by_provider",
            organization=request.user.organization,
            target_type="user",
            target_id=worker.pk,
            details={"username": worker.username},
        )
        return Response({"message": f"Password reset for {worker.username}."})


class ProviderPasswordResetListView(APIView):
    permission_classes = [IsProviderRole]

    @extend_schema(
        responses={200: PasswordResetRequestSerializer(many=True)},
        description="List pending worker password reset requests for the provider's organization.",
        tags=["provider - password resets"],
    )
    def get(self, request):
        qs = PasswordResetRequest.objects.select_related("user", "resolved_by").filter(
            user__role=User.Role.WORKER,
            user__organization=request.user.organization,
            status=PasswordResetRequest.Status.PENDING,
        )
        return Response(PasswordResetRequestSerializer(qs[:20], many=True).data)
