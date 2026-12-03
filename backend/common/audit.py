from typing import Any
from .models import AuditLog


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def record_audit(
    request,
    action: str,
    *,
    actor=None,
    organization=None,
    target_type: str = "",
    target_id: Any = "",
    details: dict[str, Any] | None = None,
) -> AuditLog:
    user = actor
    if user is None and request is not None and getattr(request, "user", None) and request.user.is_authenticated:
        user = request.user

    org = organization
    if org is None and user is not None and getattr(user, "organization_id", None):
        org = user.organization

    return AuditLog.objects.create(
        actor=user if user and getattr(user, "pk", None) else None,
        actor_username=getattr(user, "username", "") if user else "",
        actor_role=getattr(user, "role", "") if user else "",
        organization=org,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id not in (None, "") else "",
        details=details or {},
        ip_address=get_client_ip(request),
    )
