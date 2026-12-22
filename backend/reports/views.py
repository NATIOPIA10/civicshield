import logging
import base64
import binascii
from datetime import date, datetime, time, timedelta
from django.core.files.base import ContentFile
from django.conf import settings
from django.db.models import Count, Q
from django.db.models.functions import ExtractYear, TruncDate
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
    StaffReportManagementSerializer,
    StaffReportActionSerializer,
)
from .services import (
    create_report_with_tracking_code,
    verify_tracking_code,
)


logger = logging.getLogger(__name__)

REPORT_DATE_PRESETS = {
    "all",
    "today",
    "yesterday",
    "this_week",
    "last_week",
    "this_month",
    "last_month",
    "this_year",
    "last_year",
    "custom",
}


def _management_date_range(query_params):
    preset = query_params.get("date_preset")
    start_value = query_params.get("start_date")
    end_value = query_params.get("end_date")
    date_value = query_params.get("date")
    week_value = query_params.get("week_of")
    year_value = query_params.get("year")
    month_value = query_params.get("month")
    day_value = query_params.get("day")
    explicit_selectors = [
        bool(date_value),
        bool(week_value),
        bool(year_value or month_value or day_value),
    ]
    if sum(explicit_selectors) > 1:
        raise ValidationError({"date_filter": "Choose one calendar date filter at a time."})
    if (date_value or week_value or year_value or month_value) and (
        preset is not None or start_value or end_value
    ):
        raise ValidationError({"date_filter": "Calendar filters cannot be combined with preset or range dates."})
    if (start_value or end_value) and preset not in (None, "custom"):
        raise ValidationError({"date_range": "Choose either a preset or a custom date range."})

    def parse_date(value, field):
        try:
            parsed = date.fromisoformat(value)
        except (TypeError, ValueError):
            raise ValidationError({field: "Enter a date in YYYY-MM-DD format."})
        if parsed.isoformat() != value:
            raise ValidationError({field: "Enter a date in YYYY-MM-DD format."})
        if parsed.year == 9999:
            raise ValidationError({field: "Date must be before year 9999."})
        return parsed

    if date_value:
        start = end = parse_date(date_value, "date")
    elif week_value:
        selected_day = parse_date(week_value, "week_of")
        start = selected_day - timedelta(days=selected_day.weekday())
        end = start + timedelta(days=6)
    elif year_value or month_value or day_value:
        if not year_value:
            raise ValidationError({"year": "Choose a year."})
        if day_value and not month_value:
            raise ValidationError({"month": "Choose a month for the selected date."})
        try:
            selected_year = int(year_value)
        except (TypeError, ValueError):
            raise ValidationError({"year": "Choose a valid year."})
        if selected_year < 1 or selected_year > 9998:
            raise ValidationError({"year": "Choose a year between 1 and 9998."})
        if month_value:
            try:
                selected_month = int(month_value)
            except (TypeError, ValueError):
                raise ValidationError({"month": "Choose a month from 1 to 12."})
            if selected_month < 1 or selected_month > 12:
                raise ValidationError({"month": "Choose a month from 1 to 12."})
            start = date(selected_year, selected_month, 1)
            if day_value:
                try:
                    start = date(selected_year, selected_month, int(day_value))
                except (TypeError, ValueError):
                    raise ValidationError(
                        {"day": "Choose a valid day for the selected month and year."}
                    )
                end = start
            elif selected_month == 12:
                end = date(selected_year, 12, 31)
            else:
                end = date(selected_year, selected_month + 1, 1) - timedelta(days=1)
        else:
            start = date(selected_year, 1, 1)
            end = date(selected_year, 12, 31)
    else:
        if preset is None and (start_value or end_value):
            preset = "custom"
        if preset is None:
            preset = "all"
    if not any(explicit_selectors) and preset not in REPORT_DATE_PRESETS:
        raise ValidationError({"date_preset": "Choose a supported date period."})

    if not (date_value or week_value or year_value or month_value) and preset == "all":
        return None, None

    if not (date_value or week_value or year_value or month_value):
        today = timezone.localdate()
        if preset == "today":
            start = end = today
        elif preset == "yesterday":
            start = end = today - timedelta(days=1)
        elif preset in ("this_week", "last_week"):
            start = today - timedelta(days=today.weekday())
            if preset == "last_week":
                start -= timedelta(days=7)
            end = start + timedelta(days=6)
        elif preset in ("this_month", "last_month"):
            first_this_month = date(today.year, today.month, 1)
            if preset == "this_month":
                start = first_this_month
                end = date(today.year, today.month, 1) + timedelta(days=32)
                end = date(end.year, end.month, 1) - timedelta(days=1)
            else:
                end = first_this_month - timedelta(days=1)
                start = date(end.year, end.month, 1)
        elif preset in ("this_year", "last_year"):
            selected_year = today.year if preset == "this_year" else today.year - 1
            start = date(selected_year, 1, 1)
            end = date(selected_year, 12, 31)
        elif preset == "custom":
            if not start_value or not end_value:
                raise ValidationError(
                    {"date_range": "A custom period requires both start_date and end_date."}
                )
            start = parse_date(start_value, "start_date")
            end = parse_date(end_value, "end_date")

    if start > end:
        raise ValidationError({"date_range": "The start date must not be after the end date."})

    current_tz = timezone.get_current_timezone()
    start_at = timezone.make_aware(datetime.combine(start, time.min), current_tz)
    end_at = timezone.make_aware(
        datetime.combine(end + timedelta(days=1), time.min),
        current_tz,
    )
    return start_at, end_at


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

    def _management_list(self, request, reports):
        params = request.query_params
        start_at, end_at = _management_date_range(params)
        available_years = list(
            reports.annotate(
                report_year=ExtractYear(
                    "submitted_at",
                    tzinfo=timezone.get_current_timezone(),
                )
            )
            .values_list("report_year", flat=True)
            .distinct()
            .order_by("-report_year")
        )
        if start_at:
            reports = reports.filter(submitted_at__gte=start_at, submitted_at__lt=end_at)

        search = params.get("search", "").strip()
        if len(search) > 200:
            raise ValidationError({"search": "Search must be 200 characters or fewer."})
        if search:
            category_choices = [
                value
                for value, label in Report.Category.choices
                if search.casefold() in label.casefold()
            ]
            reports = reports.filter(
                Q(id__icontains=search)
                | Q(description__icontains=search)
                | Q(category__icontains=search)
                | Q(category__in=category_choices)
                | Q(area__icontains=search)
                | Q(organization__name__icontains=search)
            )

        category = params.get("category")
        if category:
            if category not in Report.Category.values:
                raise ValidationError({"category": "Choose a valid service category."})
            reports = reports.filter(category=category)

        institution = params.get("institution") or params.get("organization")
        if institution:
            reports = reports.filter(organization_id=institution)

        location = params.get("location", "").strip()
        if location:
            reports = reports.filter(area__icontains=location)

        resolution_status = params.get("resolution_status")
        if resolution_status and resolution_status not in ("resolved", "unresolved"):
            raise ValidationError(
                {"resolution_status": "Choose resolved or unresolved."}
            )
        summary_reports = reports
        if resolution_status == "resolved":
            summary_reports = summary_reports.filter(status=Report.Status.CLOSED)
        elif resolution_status == "unresolved":
            summary_reports = summary_reports.exclude(status=Report.Status.CLOSED)

        status_filter = params.get("status", "").strip()
        status_values = [value.strip() for value in status_filter.split(",") if value.strip()]
        invalid_statuses = set(status_values) - set(Report.Status.values)
        if invalid_statuses:
            raise ValidationError({"status": "Choose valid report statuses."})
        if status_values:
            reports = summary_reports.filter(status__in=status_values)
        else:
            reports = summary_reports

        ordering = params.get("ordering", "-submitted_at")
        allowed_ordering = {
            "-submitted_at",
            "submitted_at",
            "-updated_at",
            "updated_at",
            "status",
            "category",
            "area",
            "id",
        }
        if ordering not in allowed_ordering:
            raise ValidationError({"ordering": "Choose a supported sort order."})

        try:
            page = int(params.get("page", "1"))
            page_size = int(params.get("page_size", "25"))
        except ValueError:
            raise ValidationError({"page": "Page and page_size must be positive integers."})
        if page < 1:
            raise ValidationError({"page": "Page must be a positive integer."})
        if page_size < 1 or page_size > 100:
            raise ValidationError({"page_size": "Page size must be between 1 and 100."})

        by_status = {
            item["status"]: item["count"]
            for item in summary_reports.values("status").annotate(count=Count("pk"))
        }
        report_dates = []
        if params.get("year") and params.get("month"):
            report_dates = list(
                reports.annotate(
                    report_date=TruncDate(
                        "submitted_at",
                        tzinfo=timezone.get_current_timezone(),
                    )
                )
                .values_list("report_date", flat=True)
                .distinct()
                .order_by("report_date")
            )
        status_counts = {
            value: by_status.get(value, 0) for value in Report.Status.values
        }
        count = reports.count()
        total_pages = (count + page_size - 1) // page_size
        ordered = reports.order_by(ordering, "id" if ordering != "id" else "submitted_at")
        page_reports = ordered[(page - 1) * page_size : page * page_size]

        return Response(
            {
                "count": count,
                "page": page,
                "pageSize": page_size,
                "totalPages": total_pages,
                "availableYears": available_years,
                "reportDates": [value.isoformat() for value in report_dates if value],
                "results": StaffReportManagementSerializer(page_reports, many=True).data,
                "summary": {
                    "submitted": status_counts[Report.Status.SUBMITTED],
                    "awaitingReview": status_counts[Report.Status.UNDER_REVIEW],
                    "assigned": status_counts[Report.Status.ASSIGNED],
                    "inProgress": status_counts[Report.Status.IN_PROGRESS],
                    "awaitingApproval": status_counts[Report.Status.RESOLUTION_SUBMITTED],
                    "returned": status_counts[Report.Status.RETURNED],
                    "resolved": status_counts[Report.Status.CLOSED],
                    "byStatus": status_counts,
                },
            },
            status=status.HTTP_200_OK,
        )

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

        if request.query_params.get("manage") == "1":
            reports = Report.objects.select_related("organization").all()
            if request.user.role == "provider":
                if request.user.organization_id is None:
                    reports = reports.none()
                else:
                    reports = reports.filter(
                        organization_id=request.user.organization_id,
                        category=request.user.organization.category,
                    )
            return self._management_list(request, reports)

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
                Report.Status.ASSIGNED,
                Report.Status.IN_PROGRESS,
                Report.Status.RETURNED,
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