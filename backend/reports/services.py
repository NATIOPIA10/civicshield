import hashlib
import hmac
import secrets
from datetime import timedelta
from django.conf import settings
from django.db import transaction
from django.utils.dateparse import parse_datetime
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from .exceptions import InvalidTransition
from .models import AuditLog, Evidence, Notification, Report, ReportStatus, StatusHistory, User, WorkOrder, WorkOrderStatus

PUBLIC_STATUS = {
    ReportStatus.SUBMITTED: "Received",
    ReportStatus.UNDER_REVIEW: "Under review",
    ReportStatus.NEEDS_CLARIFICATION: "More information needed",
    ReportStatus.ACCEPTED: "Accepted",
    ReportStatus.WORK_PLANNING: "Work planning",
    ReportStatus.IN_PROGRESS: "Work in progress",
    ReportStatus.PENDING_INSPECTION: "Work submitted for review",
    ReportStatus.MORE_EVIDENCE_REQUIRED: "More information needed",
    ReportStatus.RESOLVED: "Resolved",
    ReportStatus.REOPENED: "Reopened",
    ReportStatus.REJECTED: "Rejected",
    ReportStatus.DUPLICATE_LINKED: "Linked to an existing report",
    ReportStatus.WITHDRAWN: "Withdrawn",
}


def tracking_digest(code):
    return hmac.new(
        settings.CIVICSHIELD_TRACKING_SECRET.encode(),
        code.strip().upper().encode(),
        hashlib.sha256,
    ).hexdigest()


def generate_tracking_code():
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return f"{''.join(secrets.choice(alphabet) for _ in range(6))}-{''.join(secrets.choice(alphabet) for _ in range(6))}"


def report_by_tracking(report_id, code):
    try:
        report = Report.objects.get(pk=report_id.strip().upper())
    except Report.DoesNotExist:
        report = None
    # Always perform a constant-time comparison, including for unknown identifiers.
    expected = report.tracking_hash if report else "0" * 64
    matched = hmac.compare_digest(expected, tracking_digest(code))
    return report if report and matched else None


def log_action(actor, report, action, details=None, request=None):
    AuditLog.objects.create(
        actor=actor,
        report=report,
        action=action,
        details=details or {},
        ip_address=request.META.get("REMOTE_ADDR") if request else None,
    )


def notify_administrators(report, event, message):
    for administrator in User.objects.filter(role=User.Role.ADMIN, is_active=True):
        Notification.objects.create(
            recipient=administrator,
            report=report,
            event=event,
            message=message[:240],
        )


def change_status(report, status, actor=None, reason="", request=None):
    previous = report.status
    report.status = status
    report.save(update_fields=["status", "updated_at"])
    StatusHistory.objects.create(
        report=report,
        previous_status=previous,
        new_status=status,
        actor=actor,
        reason=reason,
    )
    log_action(actor, report, "status_changed", {"from": previous, "to": status, "reason": reason}, request)
    if report.organization_id:
        for user in report.organization.users.filter(is_active=True):
            Notification.objects.create(recipient=user, report=report, event="status_changed", message=f"Report {report.id}: {PUBLIC_STATUS[status]}")
    if actor and actor.role == User.Role.PROVIDER:
        notify_administrators(
            report,
            "resolution_submitted" if status == ReportStatus.PENDING_INSPECTION else "work_started",
            f"Report {report.id}: {PUBLIC_STATUS[status]}",
        )


@transaction.atomic
def transition_report(report, actor, action, data, request=None):
    admin = actor.role == User.Role.ADMIN
    reason = str(data.get("reason", "")).strip()
    current = report.status
    admin_actions = {
        "start_review", "accept", "request_clarification", "reject", "mark_duplicate",
        "assign", "reassign", "change_category", "request_evidence", "return",
        "approve", "reopen", "set_visibility",
    }
    provider_actions = {"acknowledge", "start_work", "progress", "submit_resolution"}
    if action in admin_actions and not admin:
        raise PermissionDenied("This action requires a city administrator.")
    if action in provider_actions and admin:
        raise PermissionDenied("This action requires a service-provider representative.")

    if action == "start_review":
        _require(current == ReportStatus.SUBMITTED)
        change_status(report, ReportStatus.UNDER_REVIEW, actor, request=request)
    elif action == "accept":
        _require(current == ReportStatus.UNDER_REVIEW)
        change_status(report, ReportStatus.ACCEPTED, actor, request=request)
    elif action == "request_clarification":
        _require(current in (ReportStatus.UNDER_REVIEW, ReportStatus.NEEDS_CLARIFICATION))
        _require_reason(reason)
        change_status(report, ReportStatus.NEEDS_CLARIFICATION, actor, reason, request)
    elif action == "reject":
        _require(current in (ReportStatus.UNDER_REVIEW, ReportStatus.NEEDS_CLARIFICATION))
        _require_reason(reason)
        change_status(report, ReportStatus.REJECTED, actor, reason, request)
    elif action == "mark_duplicate":
        _require(current == ReportStatus.UNDER_REVIEW)
        target = Report.objects.filter(pk=data.get("duplicateOf")).first()
        if not target or target.pk == report.pk:
            raise ValueError("Select a different existing report to link as the original.")
        report.duplicate_of = target
        report.save(update_fields=["duplicate_of", "updated_at"])
        change_status(report, ReportStatus.DUPLICATE_LINKED, actor, f"Linked to {target.pk}", request)
    elif action == "assign":
        _require(current in (ReportStatus.ACCEPTED, ReportStatus.WORK_PLANNING, ReportStatus.REOPENED))
        from .models import Organization
        organization = Organization.objects.filter(pk=data.get("orgId"), is_active=True, categories__code=report.category).first()
        if not organization:
            raise ValueError("Choose an active organization responsible for this category.")
        description = str(data.get("description", "Work for report " + report.pk)).strip()
        if not description or len(description) > 2000:
            raise ValueError("Provide a work description of at most 2000 characters.")
        priority, deadline = _work_order_fields(data)
        work = WorkOrder.objects.create(
            report=report, organization=organization, description=description,
            priority=priority, deadline=deadline, created_by=actor,
        )
        report.organization = organization
        report.deadline = deadline
        report.save(update_fields=["organization", "deadline", "updated_at"])
        if current != ReportStatus.WORK_PLANNING:
            change_status(report, ReportStatus.WORK_PLANNING, actor, request=request)
        log_action(actor, report, "work_order_created", {"workOrderId": work.pk, "organizationId": organization.pk}, request)
        for user in organization.users.filter(is_active=True):
            Notification.objects.create(recipient=user, report=report, event="assignment", message=f"Report {report.id} has been assigned to your organization.")
    elif action == "reassign":
        _require(current in (ReportStatus.WORK_PLANNING, ReportStatus.IN_PROGRESS, ReportStatus.MORE_EVIDENCE_REQUIRED, ReportStatus.REOPENED))
        from .models import Organization
        organization = Organization.objects.filter(pk=data.get("orgId"), is_active=True, categories__code=report.category).first()
        if not organization:
            raise ValueError("Choose an active organization responsible for this category.")
        if organization.pk == report.organization_id:
            raise ValueError("Choose a different organization to reassign this report.")
        description = str(data.get("description", "Reassigned work for report " + report.pk)).strip()
        if not description or len(description) > 2000:
            raise ValueError("Provide a work description of at most 2000 characters.")
        priority, deadline = _work_order_fields(data)
        previous_org_id = report.organization_id
        report.work_orders.filter(
            organization_id=previous_org_id,
            status__in=[WorkOrderStatus.PLANNED, WorkOrderStatus.ACKNOWLEDGED, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.BLOCKED, WorkOrderStatus.RETURNED],
        ).update(status=WorkOrderStatus.CANCELLED)
        work = WorkOrder.objects.create(
            report=report, organization=organization, description=description,
            priority=priority, deadline=deadline, created_by=actor,
        )
        report.organization = organization
        report.deadline = deadline
        report.save(update_fields=["organization", "deadline", "updated_at"])
        if current != ReportStatus.WORK_PLANNING:
            change_status(report, ReportStatus.WORK_PLANNING, actor, "Reassigned to a different service provider.", request)
        log_action(actor, report, "report_reassigned", {"fromOrganizationId": previous_org_id, "toOrganizationId": organization.pk, "workOrderId": work.pk}, request)
        for user in organization.users.filter(is_active=True):
            Notification.objects.create(recipient=user, report=report, event="assignment", message=f"Report {report.id} has been reassigned to your organization.")
    elif action == "change_category":
        _require(current in (
            ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW, ReportStatus.NEEDS_CLARIFICATION,
            ReportStatus.ACCEPTED, ReportStatus.WORK_PLANNING, ReportStatus.IN_PROGRESS,
            ReportStatus.MORE_EVIDENCE_REQUIRED, ReportStatus.REOPENED,
        ))
        from .models import Category
        category = data.get("category")
        if category not in Category.values:
            raise ValueError("Choose one of the service categories.")
        if category == report.category:
            raise ValueError("The report already has this category.")
        _require_reason(reason)
        previous_category = report.category
        report.category = category
        update_fields = ["category", "updated_at"]
        requires_reassignment = bool(
            report.organization_id
            and not report.organization.categories.filter(code=category).exists()
        )
        if requires_reassignment:
            old_organization_id = report.organization_id
            report.organization = None
            report.deadline = None
            update_fields.extend(["organization", "deadline"])
            report.work_orders.filter(
                organization_id=old_organization_id,
                status__in=[WorkOrderStatus.PLANNED, WorkOrderStatus.ACKNOWLEDGED, WorkOrderStatus.IN_PROGRESS, WorkOrderStatus.BLOCKED, WorkOrderStatus.RETURNED],
            ).update(status=WorkOrderStatus.CANCELLED)
        report.save(update_fields=update_fields)
        log_action(actor, report, "category_changed", {"from": previous_category, "to": category, "reason": reason}, request)
        if requires_reassignment and current != ReportStatus.UNDER_REVIEW:
            change_status(report, ReportStatus.UNDER_REVIEW, actor, "Category changed; report returned for reassignment.", request)
    elif action == "acknowledge":
        _require(current == ReportStatus.WORK_PLANNING)
        work = _provider_work_order(report, actor)
        work.status = WorkOrderStatus.ACKNOWLEDGED
        work.save(update_fields=["status", "updated_at"])
        log_action(actor, report, "assignment_acknowledged", {"workOrderId": work.pk}, request)
        notify_administrators(report, "assignment_acknowledged", f"Assignment acknowledged for report {report.id}.")
    elif action == "start_work":
        _require(current in (ReportStatus.WORK_PLANNING, ReportStatus.REOPENED, ReportStatus.MORE_EVIDENCE_REQUIRED))
        work = _provider_work_order(report, actor)
        work.status = WorkOrderStatus.IN_PROGRESS
        work.save(update_fields=["status", "updated_at"])
        if current != ReportStatus.IN_PROGRESS:
            change_status(report, ReportStatus.IN_PROGRESS, actor, request=request)
    elif action == "progress":
        _require(current == ReportStatus.IN_PROGRESS)
        work = _provider_work_order(report, actor)
        text = str(data.get("text", "")).strip()
        if not text:
            raise ValueError("Describe the progress update.")
        from .models import WorkProgress
        blocked = bool(data.get("blocked"))
        WorkProgress.objects.create(work_order=work, actor=actor, update=text, blocker=blocked)
        if blocked:
            work.status = WorkOrderStatus.BLOCKED
            work.save(update_fields=["status", "updated_at"])
        log_action(actor, report, "progress_updated", {"workOrderId": work.pk, "blocked": blocked}, request)
    elif action == "submit_resolution":
        _require(current in (ReportStatus.IN_PROGRESS, ReportStatus.MORE_EVIDENCE_REQUIRED))
        work = _provider_work_order(report, actor)
        summary = str(data.get("summary", "")).strip()
        if len(summary) < 10:
            raise ValueError("Describe the action taken in at least 10 characters.")
        from .models import Resolution
        Resolution.objects.update_or_create(work_order=work, defaults={"summary": summary, "submitted_by": actor, "reviewed_by": None, "reviewed_at": None, "decision_reason": ""})
        work.status = WorkOrderStatus.SUBMITTED
        work.save(update_fields=["status", "updated_at"])
        change_status(report, ReportStatus.PENDING_INSPECTION, actor, request=request)
    elif action in ("request_evidence", "return"):
        _require(current == ReportStatus.PENDING_INSPECTION)
        _require_reason(reason)
        work = report.work_orders.filter(status=WorkOrderStatus.SUBMITTED).order_by("-created_at").first()
        if not work:
            raise ValueError("No submitted work is waiting for review.")
        work.status = WorkOrderStatus.RETURNED
        work.save(update_fields=["status", "updated_at"])
        work.resolution.reviewed_by = actor
        work.resolution.reviewed_at = timezone.now()
        work.resolution.decision_reason = reason
        work.resolution.save(update_fields=["reviewed_by", "reviewed_at", "decision_reason"])
        change_status(report, ReportStatus.MORE_EVIDENCE_REQUIRED, actor, reason, request)
    elif action == "approve":
        _require(current == ReportStatus.PENDING_INSPECTION)
        work = report.work_orders.filter(status=WorkOrderStatus.SUBMITTED).order_by("-created_at").first()
        if not work:
            raise ValueError("No submitted work is waiting for review.")
        if not work.evidence.exists():
            raise ValueError("Supporting resolution evidence is required before approval.")
        work.status = WorkOrderStatus.APPROVED
        work.save(update_fields=["status", "updated_at"])
        work.resolution.reviewed_by = actor
        work.resolution.reviewed_at = timezone.now()
        work.resolution.save(update_fields=["reviewed_by", "reviewed_at"])
        change_status(report, ReportStatus.RESOLVED, actor, request=request)
    elif action == "reopen":
        _require(current == ReportStatus.RESOLVED)
        _require_reason(reason)
        change_status(report, ReportStatus.REOPENED, actor, reason, request)
    elif action == "note":
        text = str(data.get("text", "")).strip()
        if not text or len(text) > 2000:
            raise ValueError("Write an internal note of at most 2000 characters.")
        from .models import InternalNote
        InternalNote.objects.create(report=report, author=actor, text=text)
        log_action(actor, report, "internal_note_added", {}, request)
    elif action == "set_visibility":
        report.hide_photo = bool(data.get("hidePhoto"))
        report.hide_location = bool(data.get("hideLocation"))
        report.save(update_fields=["hide_photo", "hide_location", "updated_at"])
        if "hideEvidence" in data:
            Evidence.objects.filter(work_order__report=report).update(public=not bool(data["hideEvidence"]))
        log_action(actor, report, "public_visibility_changed", {"hidePhoto": report.hide_photo, "hideLocation": report.hide_location, "hideEvidence": data.get("hideEvidence")}, request)
    else:
        raise ValueError("Unknown report action.")

    return Report.objects.prefetch_related("history", "notes", "work_orders__resolution", "work_orders__evidence").select_related("organization").get(pk=report.pk)


def _require(condition, message="This action is not allowed for your role or the report's current status."):
    if not condition:
        raise InvalidTransition(message)


def _require_reason(reason):
    if len(reason) < 5:
        raise ValueError("Provide a reason of at least five characters.")


def _work_order_fields(data):
    priority = str(data.get("priority", "normal"))
    if priority not in {"low", "normal", "high", "urgent"}:
        raise ValueError("Choose a valid work priority.")
    deadline_value = data.get("deadline")
    if deadline_value in (None, ""):
        return priority, None
    deadline = deadline_value if hasattr(deadline_value, "tzinfo") else parse_datetime(str(deadline_value))
    if deadline is None:
        raise ValueError("Provide a valid ISO 8601 work deadline.")
    if timezone.is_naive(deadline):
        deadline = timezone.make_aware(deadline)
    return priority, deadline


def _provider_work_order(report, actor):
    work = report.work_orders.filter(organization_id=actor.organization_id).order_by("-created_at").first()
    if not work:
        from rest_framework.exceptions import NotFound
        raise NotFound()
    return work
