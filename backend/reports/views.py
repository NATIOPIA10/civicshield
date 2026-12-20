import logging
import base64
import binascii
from django.core.files.base import ContentFile
from django.conf import settings
from drf_spectacular.utils import extend_schema
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import (
    APIException,
    NotFound,
    ValidationError,
)
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.storage import (
    StorageConfigurationError,
    upload_image,
    delete_image,
    create_signed_url,
)
from common.audit import record_audit
from accounts.permissions import IsActiveStaff
from organizations.models import Organization
from workflow.models import ReportResolution, ReportStatusHistory, ReportNote

from .models import Report
from .serializers import (
    PublicReportCreateSerializer,
    TrackRequestSerializer,
    PublicReportCreateResponseSerializer,
    PublicReportTrackResponseSerializer,
    StaffReportSerializer,
    StaffReportActionSerializer,
)
from .services import (
    create_report_with_tracking_code,
    verify_tracking_code,
)


logger = logging.getLogger(__name__)


class PhotoStorageUnavailable(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "Photo uploads are temporarily unavailable."


@extend_schema(
    request=PublicReportCreateSerializer,
    responses={201: PublicReportCreateResponseSerializer},
    description="Submit a public citizen issue report.",
    tags=["public"],
)
class PublicReportCreateView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        serializer = PublicReportCreateSerializer(data=request.data)
        try:
            serializer.is_valid(raise_exception=True)
        except ValidationError as exc:
            if settings.DEBUG:
                logger.warning(
                    "Citizen report validation failed: %s",
                    exc.detail,
                )
            raise

        report_data = serializer.validated_data.copy()
        photo = report_data.pop("photo", None)

        photo_path = None

        if photo:
            try:
                photo_path = upload_image(photo)
            except ValueError as exc:
                raise ValidationError({"photo": str(exc)})
            except StorageConfigurationError as exc:
                raise PhotoStorageUnavailable() from exc
            except Exception as exc:
                logger.exception("Citizen photo upload failed.")
                raise APIException(
                    "Photo upload failed. Please try again."
                ) from exc

        category = report_data["category"]

        report_data["original_category"] = category
        report_data["citizen_photo_path"] = photo_path
        report_data["hide_photo"] = True
        report_data["hide_location"] = True
        report_data["hide_description"] = True
        report_data["hide_area"] = True
        report_data["hide_evidence"] = True

        try:
            report, tracking_code = create_report_with_tracking_code(
                **report_data
            )
        except Exception:
            logger.exception("Citizen report database creation failed.")
            if photo_path:
                try:
                    delete_image(photo_path)
                except Exception:
                    logger.exception(
                        "Failed to clean up uploaded citizen photo."
                    )
            raise

        return Response(
            {
                "reportId": report.id,
                "trackingCode": tracking_code,
                "submittedAt": report.submitted_at,
            },
            status=status.HTTP_201_CREATED,
        )

@extend_schema(
    request=TrackRequestSerializer,
    responses={200: PublicReportTrackResponseSerializer},
    description="Track a submitted report using its report ID and tracking code.",
    tags=["public"],
)
class PublicReportTrackView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    STATUS_LABELS = {
        "submitted": "Received",
        "under_review": "Under review",
        "incomplete": "More information needed",
        "duplicate": "Merged with an existing report",
        "assigned": "Assigned to a service provider",
        "in_progress": "Work in progress",
        "resolution_submitted": "Awaiting inspection",
        "returned": "Returned for further work",
        "closed": "Resolved",
    }

    STATUS_DESCRIPTIONS = {
        "submitted": "Your report was received and is waiting for City Administration review.",
        "under_review": "The City Administration is reviewing your report.",
        "incomplete": "The City Administration needs more information before processing can continue.",
        "duplicate": "The City Administration identified this report as a duplicate.",
        "assigned": "The report was assigned to a responsible service institution.",
        "in_progress": "The responsible service institution has started work.",
        "resolution_submitted": "The institution submitted its work for City Administration inspection.",
        "returned": "The City Administration returned the work for further action.",
        "closed": "The City Administration approved the resolution.",
    }

    def post(self, request):
        serializer = TrackRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        report_id = serializer.validated_data["reportId"]
        tracking_code = serializer.validated_data["trackingCode"]

        report = (
            Report.objects.select_related("organization")
            .filter(pk=report_id)
            .first()
        )

        if report is None:
            verify_tracking_code(tracking_code, "0" * 64)
            raise NotFound("Report not found.")

        if not verify_tracking_code(
            tracking_code,
            report.tracking_code_hash,
        ):
            raise NotFound("Report not found.")

        timeline = [
            {
                "status": item.status,
                "label": self.STATUS_LABELS.get(
                    item.status,
                    item.status.replace("_", " ").title(),
                ),
                "at": item.created_at.isoformat(),
                "description": self.STATUS_DESCRIPTIONS.get(
                    item.status,
                    "The report status was updated.",
                ),
            }
            for item in report.status_history.all()
        ]

        resolution_text = None
        resolution_date = None
        evidence_url = None

        if report.status == Report.Status.CLOSED:
            approved_resolution = (
                report.resolutions.filter(
                    review_status=ReportResolution.ReviewStatus.APPROVED
                )
                .order_by("-submitted_at")
                .first()
            )

            if approved_resolution:
                resolution_text = approved_resolution.summary
                resolution_date = (
                    approved_resolution.reviewed_at
                    or approved_resolution.submitted_at
                ).isoformat()
                if approved_resolution.evidence_path:
                    evidence_url = create_signed_url(
                        approved_resolution.evidence_path,
                    )

        return Response(
            {
                "id": report.id,
                "category": report.category,
                "status": report.status,
                "description": report.description,
                "area": report.area,
                "submittedAt": report.submitted_at.isoformat(),
                "lastUpdatedAt": report.updated_at.isoformat(),
                "statusLabel": self.STATUS_LABELS.get(
                    report.status,
                    report.status.replace("_", " ").title(),
                ),
                "organizationName": (
                    report.organization.name
                    if report.organization_id
                    else None
                ),
                "isResolved": report.status == Report.Status.CLOSED,
                "timeline": timeline,
                "resolution": resolution_text,
                "resolutionDate": resolution_date,
                "evidenceUrl": evidence_url,
                "categoryChanged": (
                    report.category != report.original_category
                ),
                "feedbackGiven": hasattr(report, "feedback"),
            },
            status=status.HTTP_200_OK,
        )


class StaffReportListView(APIView):
    permission_classes = [IsActiveStaff]

    def get(self, request):
        if request.user.role not in ("admin", "provider"):
            return Response(
                {"code": "forbidden", "message": "Workers cannot access report management."},
                status=status.HTTP_403_FORBIDDEN,
            )

        reports = Report.objects.select_related("organization").prefetch_related(
            "status_history",
            "internal_notes",
            "resolutions",
        ).all()

        if request.user.role == "provider":
            if request.user.organization_id is None:
                reports = reports.none()
            else:
                reports = reports.filter(
                    organization_id=request.user.organization_id,
                    category=request.user.organization.category,
                )

        status_filter = request.query_params.get("status")
        category = request.query_params.get("category")
        organization = request.query_params.get("organization")

        if status_filter in Report.Status.values:
            reports = reports.filter(status=status_filter)
        if category in Report.Category.values:
            reports = reports.filter(category=category)
        if organization and request.user.role == "admin":
            reports = reports.filter(organization_id=organization)

        return Response(
            StaffReportSerializer(reports, many=True).data,
            status=status.HTTP_200_OK,
        )


class StaffReportDetailView(APIView):
    permission_classes = [IsActiveStaff]

    def get_report(self, request, report_id):
        report = (
            Report.objects.select_related("organization")
            .prefetch_related(
                "status_history",
                "internal_notes",
                "resolutions",
            )
            .filter(pk=report_id)
            .first()
        )
        if report is None:
            return None
        if request.user.role == "provider":
            if (
                request.user.organization_id is None
                or report.organization_id != request.user.organization_id
                or report.category != request.user.organization.category
            ):
                return None
        if request.user.role == "worker":
            return None
        return report

    def get(self, request, report_id):
        report = self.get_report(request, report_id)
        if report is None:
            return Response(
                {"code": "not_found", "message": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(StaffReportSerializer(report).data)

    @transaction.atomic
    def patch(self, request, report_id):
        report = self.get_report(request, report_id)
        if report is None:
            return Response(
                {"code": "not_found", "message": "Report not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = StaffReportActionSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"code": "validation_error", "message": "Check the submitted fields.", "fields": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        action = data["type"]
        old_status = report.status
        next_status = None
        reason = data.get("reason", "").strip()

        if action == "start_review":
            if request.user.role != "admin" or report.status != Report.Status.SUBMITTED:
                return self._invalid_transition()
            next_status = Report.Status.UNDER_REVIEW

        elif action == "mark_incomplete":
            if request.user.role != "admin" or report.status != Report.Status.UNDER_REVIEW:
                return self._invalid_transition()
            if not reason:
                return self._field_error("reason", "Explain what information is missing.")
            next_status = Report.Status.INCOMPLETE

        elif action == "mark_duplicate":
            if request.user.role != "admin" or report.status != Report.Status.UNDER_REVIEW:
                return self._invalid_transition()
            if not reason:
                return self._field_error("reason", "Explain why this report is a duplicate.")
            next_status = Report.Status.DUPLICATE

        elif action in ("assign", "reassign"):
            if request.user.role != "admin":
                return self._invalid_transition()
            allowed = (
                [Report.Status.UNDER_REVIEW]
                if action == "assign"
                else [Report.Status.ASSIGNED, Report.Status.IN_PROGRESS, Report.Status.RETURNED]
            )
            if report.status not in allowed:
                return self._invalid_transition()
            try:
                organization = Organization.objects.get(pk=int(data.get("orgId", "")))
            except (ValueError, Organization.DoesNotExist):
                return self._field_error("orgId", "Choose a valid organization.")
            if organization.category != report.category:
                return self._field_error("orgId", "Choose an organization that handles this report category.")
            if action == "reassign":
                if len(reason) < 5:
                    return self._field_error("reason", "Give a reason of at least 5 characters for reassigning this report.")
                previous_org_name = report.organization.name if report.organization else "no organization"
                sentence = reason if reason.endswith((".", "!", "?")) else f"{reason}."
                ReportNote.objects.create(
                    report=report,
                    author=request.user,
                    text=f"Reassigned from {previous_org_name} to {organization.name}. Reason: {sentence}",
                )
            report.organization = organization
            next_status = Report.Status.ASSIGNED

        elif action == "start_work":
            if request.user.role != "provider" or report.status != Report.Status.ASSIGNED:
                return self._invalid_transition()
            next_status = Report.Status.IN_PROGRESS

        elif action == "submit_resolution":
            if request.user.role != "provider" or report.status not in (
                Report.Status.IN_PROGRESS,
                Report.Status.RETURNED,
            ):
                return self._invalid_transition()
            summary = data.get("summary", "").strip()
            if len(summary) < 10:
                return self._field_error("summary", "Describe the completed action in at least 10 characters.")

            evidence_path = None
            evidence_data = data.get("evidenceData", "")
            if evidence_data:
                try:
                    encoded = evidence_data.split(",", 1)[-1]
                    content = base64.b64decode(encoded, validate=True)
                except (binascii.Error, ValueError):
                    return self._field_error("evidenceData", "Evidence must be a valid encoded image.")
                upload = ContentFile(content)
                upload.name = data.get("evidenceName", "resolution-evidence.jpg")
                try:
                    evidence_path = upload_image(upload, folder="resolutions")
                except ValueError as exc:
                    return self._field_error("evidenceData", str(exc))
                except Exception as exc:
                    logger.exception("Resolution evidence upload failed.")
                    raise APIException("Evidence upload failed. Please try again.") from exc

            ReportResolution.objects.create(
                report=report,
                summary=summary,
                evidence_path=evidence_path,
                submitted_by=request.user,
            )
            next_status = Report.Status.RESOLUTION_SUBMITTED

        elif action == "approve":
            if request.user.role != "admin" or report.status != Report.Status.RESOLUTION_SUBMITTED:
                return self._invalid_transition()
            resolution = report.resolutions.filter(review_status=ReportResolution.ReviewStatus.PENDING).order_by("-submitted_at").first()
            if resolution is None:
                return self._field_error("summary", "There is no pending resolution to approve.")
            resolution.review_status = ReportResolution.ReviewStatus.APPROVED
            resolution.reviewed_by = request.user
            resolution.reviewed_at = timezone.now()
            resolution.save(update_fields=["review_status", "reviewed_by", "reviewed_at"])
            next_status = Report.Status.CLOSED

        elif action == "return":
            if request.user.role != "admin" or report.status != Report.Status.RESOLUTION_SUBMITTED:
                return self._invalid_transition()
            if not reason:
                return self._field_error("reason", "Explain what must be corrected.")
            resolution = report.resolutions.filter(review_status=ReportResolution.ReviewStatus.PENDING).order_by("-submitted_at").first()
            if resolution is None:
                return self._field_error("summary", "There is no pending resolution to return.")
            resolution.review_status = ReportResolution.ReviewStatus.RETURNED
            resolution.reviewed_by = request.user
            resolution.reviewed_at = timezone.now()
            resolution.return_reason = reason
            resolution.save(update_fields=["review_status", "reviewed_by", "reviewed_at", "return_reason"])
            next_status = Report.Status.RETURNED

        elif action == "set_visibility":
            if request.user.role != "admin":
                return self._invalid_transition()
            if "hidePhoto" in data:
                report.hide_photo = data["hidePhoto"]
            if "hideLocation" in data:
                report.hide_location = data["hideLocation"]
            if "hideEvidence" in data:
                report.hide_evidence = data["hideEvidence"]

        elif action == "change_category":
            if request.user.role != "admin":
                return self._invalid_transition()
            if report.status not in (
                Report.Status.SUBMITTED,
                Report.Status.UNDER_REVIEW,
            ):
                return self._invalid_transition()
            new_category = data.get("category")
            if not new_category or new_category == report.category:
                return self._field_error("category", "Choose a different category.")
            if len(reason) < 5:
                return self._field_error("reason", "Give a reason of at least 5 characters.")
            old_category = report.category
            report.category = new_category
            if report.organization and report.organization.category != new_category:
                report.organization = None
                next_status = Report.Status.UNDER_REVIEW
            record_audit(
                request,
                "report_category_changed",
                organization=request.user.organization,
                target_type="report",
                target_id=report.pk,
                details={"from": old_category, "to": new_category, "reason": reason},
            )

        elif action == "note":
            text = data.get("text", "").strip()
            if not text:
                return self._field_error("text", "Write a note first.")
            ReportNote.objects.create(report=report, author=request.user, text=text)

        if next_status is not None:
            ReportStatusHistory.objects.create(
                report=report,
                status=next_status,
                previous_status=old_status,
                reason=reason,
                actor=request.user,
            )
            report.status = next_status

        report.save()
        record_audit(
            request,
            f"report_{action}",
            organization=request.user.organization,
            target_type="report",
            target_id=report.pk,
            details={"from": old_status, "to": report.status, "reason": reason},
        )
        return Response(StaffReportSerializer(report).data)

    def _invalid_transition(self):
        return Response(
            {
                "code": "invalid_transition",
                "message": "This action is not available at the report's current step.",
            },
            status=status.HTTP_409_CONFLICT,
        )

    def _field_error(self, field, message):
        return Response(
            {
                "code": "validation_error",
                "message": message,
                "fields": {field: message},
            },
            status=status.HTTP_400_BAD_REQUEST,
        )