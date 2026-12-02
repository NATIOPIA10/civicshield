from rest_framework.permissions import BasePermission
from .models import User


class IsActiveStaff(BasePermission):
    message = "Authentication required for active staff accounts."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)


class IsAdminRole(BasePermission):
    message = "This action is restricted to city administrators."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role == User.Role.ADMIN
        )


class IsProviderRole(BasePermission):
    message = "This action is restricted to service providers assigned to an organization."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role == User.Role.PROVIDER
            and user.organization_id is not None
        )


class IsWorkerRole(BasePermission):
    message = "This action is restricted to field workers."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role == User.Role.WORKER
        )
