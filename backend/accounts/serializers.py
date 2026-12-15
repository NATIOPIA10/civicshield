from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers
from organizations.models import Organization
from .models import PasswordResetRequest, User
from workflow.serializers import WorkerTaskSerializer


def validate_password_strength(value: str, user=None) -> str:
    if len(value) < 8:
        raise serializers.ValidationError("Use at least 8 characters.")
    try:
        password_validation.validate_password(value, user=user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(list(exc.messages))
    return value


class StaffUserSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    orgId = serializers.SerializerMethodField()
    organizationName = serializers.SerializerMethodField()
    isActive = serializers.BooleanField(source="is_active", read_only=True)
    mustChangePassword = serializers.BooleanField(source="must_change_password", read_only=True)
    availability = serializers.ChoiceField(choices=User.Availability.choices, read_only=True)
    createdAt = serializers.DateTimeField(source="date_joined", read_only=True)
    lastLogin = serializers.DateTimeField(source="last_login", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "username",
            "email",
            "phone",
            "position",
            "role",
            "orgId",
            "organizationName",
            "isActive",
            "mustChangePassword",
            "availability",
            "shift",
            "kebele",
            "createdAt",
            "lastLogin",
        ]

    def get_id(self, obj: User) -> str:
        return str(obj.pk)

    def get_orgId(self, obj: User) -> str | None:
        return str(obj.organization_id) if obj.organization_id is not None else None

    def get_organizationName(self, obj: User) -> str | None:
        return obj.organization.name if obj.organization_id and obj.organization else None


class WorkerWithStatsSerializer(StaffUserSerializer):
    assignedTasksCount = serializers.IntegerField(read_only=True, default=0)
    pendingTasksCount = serializers.IntegerField(read_only=True, default=0)
    inProgressTasksCount = serializers.IntegerField(read_only=True, default=0)
    completedTasksCount = serializers.IntegerField(read_only=True, default=0)
    overdueTasksCount = serializers.IntegerField(read_only=True, default=0)

    class Meta(StaffUserSerializer.Meta):
        fields = StaffUserSerializer.Meta.fields + [
            "assignedTasksCount",
            "pendingTasksCount",
            "inProgressTasksCount",
            "completedTasksCount",
            "overdueTasksCount",
        ]


class StaffLoginSerializer(serializers.Serializer):
    username = serializers.CharField(required=False, allow_blank=True)
    usernameOrEmail = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    rememberMe = serializers.BooleanField(required=False, default=False)

    def validate(self, attrs):
        identifier = (attrs.get("usernameOrEmail") or attrs.get("username") or "").strip()
        password = attrs.get("password") or ""
        if not identifier:
            raise serializers.ValidationError({"username": "Enter your username or email."})
        if not password:
            raise serializers.ValidationError({"password": "Enter your password."})

        user = (
            User.objects.select_related("organization")
            .filter(Q(username__iexact=identifier) | (Q(email__iexact=identifier) & ~Q(email="")))
            .first()
        )
        if user is None or not user.check_password(password):
            attrs["auth_error"] = "Invalid username/email or password."
            attrs["user"] = None
            attrs["identifier"] = identifier
            return attrs

        if not user.is_active:
            attrs["auth_error"] = "This account is deactivated. Contact your administrator or service provider."
            attrs["user"] = user
            attrs["identifier"] = identifier
            return attrs

        attrs["user"] = user
        attrs["identifier"] = identifier
        return attrs


class AdminCreateStaffSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    role = serializers.ChoiceField(choices=User.Role.choices)
    orgId = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    position = serializers.CharField(max_length=120, required=False, allow_blank=True)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter the person's name.")
        return clean

    def validate_username(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter a username.")
        if User.objects.filter(username__iexact=clean).exists():
            raise serializers.ValidationError("This username is already taken.")
        return clean

    def validate_email(self, value: str) -> str:
        clean = value.strip().lower()
        if clean and User.objects.filter(email__iexact=clean).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return clean

    def validate_password(self, value: str) -> str:
        return validate_password_strength(value)

    def validate(self, attrs):
        role = attrs["role"]
        org_id = (attrs.get("orgId") or "").strip()
        if role in (User.Role.PROVIDER, User.Role.WORKER):
            if not org_id:
                raise serializers.ValidationError({"orgId": "Choose an organization for this account."})
            try:
                org = Organization.objects.get(pk=int(org_id))
            except (ValueError, Organization.DoesNotExist):
                raise serializers.ValidationError({"orgId": "Selected organization was not found."})
            attrs["organization"] = org
        else:
            attrs["organization"] = None
        return attrs


class AdminUpdateStaffSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    position = serializers.CharField(max_length=120, required=False, allow_blank=True)
    isActive = serializers.BooleanField(required=False)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Name cannot be empty.")
        return clean

    def validate_email(self, value: str) -> str:
        clean = value.strip().lower()
        user_id = self.context.get("user_id")
        if clean and User.objects.filter(email__iexact=clean).exclude(pk=user_id).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return clean


class ProviderCreateWorkerSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    username = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    position = serializers.CharField(max_length=120)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter the worker's full name.")
        return clean

    def validate_username(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter a unique username.")
        if " " in clean:
            raise serializers.ValidationError("Username cannot contain spaces.")
        if User.objects.filter(username__iexact=clean).exists():
            raise serializers.ValidationError("This username is already taken.")
        return clean

    def validate_email(self, value: str) -> str:
        clean = value.strip().lower()
        if clean and User.objects.filter(email__iexact=clean).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return clean

    def validate_position(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter a worker position or job title.")
        return clean

    def validate_password(self, value: str) -> str:
        return validate_password_strength(value)


class ProviderUpdateWorkerSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    position = serializers.CharField(max_length=120, required=False)
    isActive = serializers.BooleanField(required=False)
    availability = serializers.ChoiceField(
        choices=User.Availability.choices,
        required=False,
    )
    shift = serializers.CharField(max_length=120, required=False, allow_blank=True)
    kebele = serializers.CharField(max_length=120, required=False, allow_blank=True)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter the worker's full name.")
        return clean

    def validate_position(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter a worker position or job title.")
        return clean

    def validate_email(self, value: str) -> str:
        clean = value.strip().lower()
        user_id = self.context.get("user_id")
        if clean and User.objects.filter(email__iexact=clean).exclude(pk=user_id).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return clean


class ResetPasswordSerializer(serializers.Serializer):
    newPassword = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_newPassword(self, value: str) -> str:
        return validate_password_strength(value, user=self.context.get("target_user"))


class ChangeOwnPasswordSerializer(serializers.Serializer):
    currentPassword = serializers.CharField(write_only=True, trim_whitespace=False)
    newPassword = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_newPassword(self, value: str) -> str:
        return validate_password_strength(value, user=self.context.get("user"))


class ForgotPasswordSerializer(serializers.Serializer):
    identifier = serializers.CharField(max_length=150)
    reason = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_identifier(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter your username or email.")
        return clean


class PasswordResetRequestSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    userId = serializers.SerializerMethodField()
    userName = serializers.SerializerMethodField()
    userRole = serializers.SerializerMethodField()
    orgId = serializers.SerializerMethodField()
    resolvedBy = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    resolvedAt = serializers.DateTimeField(source="resolved_at", read_only=True)

    class Meta:
        model = PasswordResetRequest
        fields = [
            "id",
            "identifier",
            "reason",
            "status",
            "userId",
            "userName",
            "userRole",
            "orgId",
            "resolvedBy",
            "createdAt",
            "resolvedAt",
        ]

    def get_id(self, obj) -> str:
        return str(obj.pk)

    def get_userId(self, obj) -> str | None:
        return str(obj.user_id) if obj.user_id else None

    def get_userName(self, obj) -> str | None:
        return obj.user.name if obj.user else None

    def get_userRole(self, obj) -> str | None:
        return obj.user.role if obj.user else None

    def get_orgId(self, obj) -> str | None:
        return str(obj.user.organization_id) if obj.user and obj.user.organization_id else None

    def get_resolvedBy(self, obj) -> str | None:
        return obj.resolved_by.name if obj.resolved_by else None


class WorkerProfileUpdateSerializer(serializers.Serializer):
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    availability = serializers.ChoiceField(
        choices=User.Availability.choices,
        required=False,
    )

    def validate_email(self, value: str) -> str:
        clean = value.strip().lower()
        user_id = self.context.get("user_id")
        if clean and User.objects.filter(email__iexact=clean).exclude(pk=user_id).exists():
            raise serializers.ValidationError("This email address is already in use.")
        return clean

class ApiMessageResponseSerializer(serializers.Serializer):
    message = serializers.CharField()


class ApiErrorResponseSerializer(serializers.Serializer):
    code = serializers.CharField()
    message = serializers.CharField()
    fields = serializers.DictField(
        child=serializers.JSONField(),
        required=False,
    )


class ApiTokenResponseSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField(required=False)
    user = StaffUserSerializer()
    rememberMe = serializers.BooleanField(required=False)


class WorkerTaskDetailResponseSerializer(serializers.Serializer):
    worker = WorkerWithStatsSerializer()
    tasks = WorkerTaskSerializer(many=True)


class PaginatedWorkerResponseSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    page = serializers.IntegerField()
    pageSize = serializers.IntegerField()
    totalPages = serializers.IntegerField()
    results = WorkerWithStatsSerializer(many=True)


class OrganizationWorkerSummaryItemSerializer(serializers.Serializer):
    orgId = serializers.CharField()
    organizationName = serializers.CharField()
    category = serializers.CharField()
    totalWorkers = serializers.IntegerField()
    activeWorkers = serializers.IntegerField()
    inactiveWorkers = serializers.IntegerField()
    workersWithAssignedTasks = serializers.IntegerField()
    workersWithCompletedTasks = serializers.IntegerField()


class AdminWorkerSummaryResponseSerializer(serializers.Serializer):
    totalOrganizations = serializers.IntegerField()
    totalWorkers = serializers.IntegerField()
    activeWorkers = serializers.IntegerField()
    inactiveWorkers = serializers.IntegerField()
    workersWithAssignedTasks = serializers.IntegerField()
    workersWithCompletedTasks = serializers.IntegerField()
    providers = OrganizationWorkerSummaryItemSerializer(many=True)


class StaffRefreshRequestSerializer(serializers.Serializer):
    refresh = serializers.CharField(required=False, allow_blank=True)


class ChangeOwnPasswordResponseSerializer(serializers.Serializer):
    message = serializers.CharField()
    user = StaffUserSerializer()