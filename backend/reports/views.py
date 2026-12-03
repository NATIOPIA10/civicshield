import re
import secrets
from io import BytesIO
from uuid import uuid4
from datetime import timedelta
from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.core import signing
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.core.files.base import ContentFile
from PIL import Image, ImageOps
from rest_framework import status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from .models import AuditLog, Category, CitizenClarification, Evidence, Feedback, KnowledgeSource, Notification, Organization, PublicAnnouncement, Report, ReportStatus, StatusHistory, User, WorkOrderStatus
from .serializers import CreateStaffUserSerializer, FeedbackSerializer, OrganizationSerializer, PublicAnnouncementAdminSerializer, ReportSubmissionSerializer, StaffUserSerializer, report_payload
from .services import PUBLIC_STATUS, change_status, generate_tracking_code, log_action, report_by_tracking, tracking_digest, transition_report


class PublicThrottle(AnonRateThrottle):
    scope = "public"

    def get_cache_key(self, request, view):
        ident = self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}


class LoginThrottle(AnonRateThrottle):
    scope = "login"


def _client_ip(request):
    return request.META.get("REMOTE_ADDR")


def _staff_report_queryset(user):
    reports = Report.objects.select_related("organization").prefetch_related(
        "history", "notes__author", "work_orders__resolution", "work_orders__evidence",
    )
    if user.role == User.Role.PROVIDER:
        reports = reports.filter(organization_id=user.organization_id)
    return reports


def _get_staff_report(request, report_id):
    report = _staff_report_queryset(request.user).filter(pk=report_id).first()
    if report is None:
        raise NotFound()
    return report


def _public_payload(report):
    timeline = []
    for event in report.history.order_by("created_at", "id"):
        label = PUBLIC_STATUS.get(event.new_status, "Status updated")
        if not timeline or timeline[-1]["label"] != label:
            item = {"label": label, "at": event.created_at.isoformat()}
            if event.new_status in (ReportStatus.NEEDS_CLARIFICATION, ReportStatus.REJECTED, ReportStatus.DUPLICATE_LINKED, ReportStatus.WITHDRAWN) and event.reason:
                item["reason"] = event.reason
            timeline.append(item)
    approved_resolution = None
    if report.status == ReportStatus.RESOLVED:
        latest = report.work_orders.filter(status=WorkOrderStatus.APPROVED).select_related("resolution").order_by("-resolution__submitted_at").first()
        if latest:
            approved_resolution = latest.resolution.summary
    latest = report.history.order_by("-created_at").first()
    return {
        "id": report.pk,
        "title": report.title,
        "status": report.status,
        "category": report.category,
        "description": report.description,
        "area": report.area,
        "submittedAt": report.created_at.isoformat(),
        "statusLabel": PUBLIC_STATUS.get(report.status, "Status updated"),
        "isResolved": report.status == ReportStatus.RESOLVED,
        "timeline": timeline,
        "resolution": approved_resolution,
        "categoryChanged": report.original_category != report.category,
        "feedbackGiven": hasattr(report, "feedback"),
        "canRespond": report.status == ReportStatus.NEEDS_CLARIFICATION,
        "clarificationRequest": latest.reason if report.status == ReportStatus.NEEDS_CLARIFICATION and latest else None,
    }


def _next_report_id():
    year = timezone.localdate().year
    for _ in range(8):
        candidate = f"CS-{year}-{secrets.randbelow(100_000_000):08d}"
        if not Report.objects.filter(pk=candidate).exists():
            return candidate
    raise RuntimeError("Could not allocate a unique report reference.")


def _sanitize_image(upload, prefix):
    if upload is None:
        return None
    upload.seek(0)
    with Image.open(upload) as source:
        image_format = source.format
        image = ImageOps.exif_transpose(source).copy()
    if image_format == "JPEG":
        image = image.convert("RGB")
        extension = "jpg"
        image.save(output := BytesIO(), format="JPEG", quality=88, optimize=True)
    elif image_format == "PNG":
        extension = "png"
        image.save(output := BytesIO(), format="PNG", optimize=True)
    else:
        extension = "webp"
        image.save(output := BytesIO(), format="WEBP", quality=88, method=5)
    return ContentFile(output.getvalue(), name=f"{prefix}-{uuid4().hex}.{extension}")


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [LoginThrottle]

    def post(self, request):
        username = str(request.data.get("username", "")).strip()
        password = str(request.data.get("password", ""))
        user = authenticate(request, username=username, password=password)
        if not user or not user.is_active or (
            user.role == User.Role.PROVIDER and (not user.organization_id or not user.organization.is_active)
        ):
            raise PermissionDenied("Invalid username or password.")
        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["organization_id"] = user.organization_id
        return Response({
            "access": str(refresh.access_token),
            "refresh": str(refresh),
            "user": _user_data(user),
        })


class MeView(APIView):
    def get(self, request):
        return Response(_user_data(request.user))


def _user_data(user):
    return {
        "id": user.pk,
        "name": user.get_full_name() or user.username,
        "username": user.username,
        "role": user.role,
        "orgId": user.organization_id,
        "organizationName": user.organization.name if user.organization_id else None,
        "organizationCategories": list(user.organization.categories.values_list("code", flat=True)) if user.organization_id else [],
        "isActive": user.is_active,
    }


class PublicReportCreateView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        serializer = ReportSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        attrs = serializer.validated_data
        tracking_code = generate_tracking_code()
        for _ in range(5):
            try:
                with transaction.atomic():
                    report = Report.objects.create(
                        id=_next_report_id(),
                        title=attrs["title"],
                        category=attrs["category"],
                        original_category=attrs["category"],
                        description=attrs["description"],
                        area=attrs["area"],
                        latitude=attrs.get("latitude"),
                        longitude=attrs.get("longitude"),
                        tracking_hash=tracking_digest(tracking_code),
                        citizen_photo=_sanitize_image(attrs.get("photo"), "citizen"),
                    )
                    StatusHistory.objects.create(report=report, previous_status="", new_status=ReportStatus.SUBMITTED)
                    log_action(None, report, "report_submitted", {"category": report.category}, request)
                    for administrator in User.objects.filter(role=User.Role.ADMIN, is_active=True):
                        Notification.objects.create(recipient=administrator, report=report, event="new_report", message=f"New report {report.pk} requires review.")
                return Response({"reportId": report.pk, "trackingCode": tracking_code}, status=status.HTTP_201_CREATED)
            except IntegrityError:
                tracking_code = generate_tracking_code()
        raise ValidationError("Report could not be created. Please try again.")


class PublicReportTrackView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def post(self, request):
        report_id = str(request.data.get("reportId", ""))
        code = str(request.data.get("trackingCode", ""))
        report = report_by_tracking(report_id, code)
        if not report:
            raise NotFound("No report matches those details.")
        return Response(_public_payload(report))


class PublicClarificationView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def post(self, request):
        report = report_by_tracking(str(request.data.get("reportId", "")), str(request.data.get("trackingCode", "")))
        if not report:
            raise NotFound("No report matches those details.")
        if report.status != ReportStatus.NEEDS_CLARIFICATION:
            return Response({"code": "invalid_transition", "message": "This report is not waiting for clarification."}, status=409)
        message = str(request.data.get("message", "")).strip()
        if len(message) < 5 or len(message) > 2000:
            raise ValidationError({"message": "Provide a response of 5 to 2000 characters."})
        with transaction.atomic():
            CitizenClarification.objects.create(report=report, message=message)
            change_status(report, ReportStatus.UNDER_REVIEW, reason="Citizen provided clarification.", request=request)
            log_action(None, report, "citizen_clarification_received", {}, request)
            for administrator in User.objects.filter(role=User.Role.ADMIN, is_active=True):
                Notification.objects.create(recipient=administrator, report=report, event="clarification_received", message=f"Citizen clarification received for report {report.pk}.")
        return Response({"ok": True})


class PublicFeedbackView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def post(self, request):
        serializer = FeedbackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        report = report_by_tracking(data["reportId"], data["trackingCode"])
        if not report:
            raise NotFound("No report matches those details.")
        if report.status != ReportStatus.RESOLVED:
            return Response({"code": "not_resolved", "message": "Feedback is available after the resolution is approved."}, status=409)
        if hasattr(report, "feedback"):
            return Response({"code": "feedback_exists", "message": "Feedback has already been submitted."}, status=409)
        with transaction.atomic():
            Feedback.objects.create(report=report, rating=data["rating"], comment=data.get("comment", ""))
            log_action(None, report, "citizen_feedback_submitted", {"rating": data["rating"]}, request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicWithdrawView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def post(self, request):
        report = report_by_tracking(str(request.data.get("reportId", "")), str(request.data.get("trackingCode", "")))
        if not report:
            raise NotFound("No report matches those details.")
        if report.status not in (ReportStatus.SUBMITTED, ReportStatus.NEEDS_CLARIFICATION):
            return Response({"code": "invalid_transition", "message": "This report can no longer be withdrawn."}, status=409)
        change_status(report, ReportStatus.WITHDRAWN, reason="Withdrawn by the citizen using their tracking credentials.", request=request)
        return Response({"ok": True})


class PublicIssuesView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def get(self, request):
        public_reports = Report.objects.filter(status__in=[
            ReportStatus.UNDER_REVIEW, ReportStatus.ACCEPTED, ReportStatus.WORK_PLANNING,
            ReportStatus.IN_PROGRESS, ReportStatus.PENDING_INSPECTION, ReportStatus.MORE_EVIDENCE_REQUIRED,
            ReportStatus.REOPENED, ReportStatus.RESOLVED,
        ])
        stats = {
            "reported": public_reports.count(),
            "underReview": public_reports.filter(status__in=[ReportStatus.UNDER_REVIEW, ReportStatus.ACCEPTED]).count(),
            "beingFixed": public_reports.exclude(status__in=[ReportStatus.UNDER_REVIEW, ReportStatus.ACCEPTED, ReportStatus.RESOLVED]).count(),
            "solved": public_reports.filter(status=ReportStatus.RESOLVED).count(),
        }
        by_category = dict(public_reports.values_list("category").annotate(count=Count("id")).values_list("category", "count"))
        return Response({"stats": stats, "byCategory": by_category})


class PublicAnnouncementListView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    def get(self, request):
        announcements = PublicAnnouncement.objects.filter(
            is_published=True,
            published_at__lte=timezone.now(),
        ).order_by("-published_at")[:50]
        return Response([{
            "id": announcement.pk,
            "title": announcement.title,
            "body": announcement.body,
            "publishedAt": announcement.published_at.isoformat(),
        } for announcement in announcements])


class AdminAnnouncementListCreateView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        announcements = PublicAnnouncement.objects.order_by("-created_at")[:200]
        return Response(PublicAnnouncementAdminSerializer(announcements, many=True).data)

    def post(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        serializer = PublicAnnouncementAdminSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        published = serializer.validated_data.get("is_published", False)
        announcement = serializer.save(
            created_by=request.user,
            published_at=timezone.now() if published else None,
        )
        log_action(request.user, None, "public_announcement_created", {
            "announcementId": announcement.pk,
            "isPublished": announcement.is_published,
        }, request)
        return Response(PublicAnnouncementAdminSerializer(announcement).data, status=status.HTTP_201_CREATED)


class AdminAnnouncementDetailView(APIView):
    def patch(self, request, announcement_id):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        announcement = get_object_or_404(PublicAnnouncement, pk=announcement_id)
        serializer = PublicAnnouncementAdminSerializer(announcement, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        was_published = announcement.is_published
        will_be_published = serializer.validated_data.get("is_published", was_published)
        published_at = announcement.published_at
        if not will_be_published:
            published_at = None
        elif not was_published or published_at is None:
            published_at = timezone.now()
        announcement = serializer.save(published_at=published_at)
        log_action(request.user, None, "public_announcement_updated", {
            "announcementId": announcement.pk,
            "isPublished": announcement.is_published,
        }, request)
        return Response(PublicAnnouncementAdminSerializer(announcement).data)


def _signed_url(kind, object_id, request):
    token = signing.dumps({"kind": kind, "id": str(object_id), "issued_for": "public"}, salt="civicshield-file", compress=True)
    return request.build_absolute_uri(f"/api/files/download?token={token}")


class FileDownloadView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        token = request.query_params.get("token", "")
        try:
            payload = signing.loads(token, salt="civicshield-file", max_age=300)
        except signing.BadSignature:
            raise NotFound()
        if payload["kind"] == "citizen":
            report = Report.objects.filter(pk=payload["id"]).first()
            if not report or not report.citizen_photo:
                raise NotFound()
            if report.status in (ReportStatus.SUBMITTED, ReportStatus.NEEDS_CLARIFICATION, ReportStatus.REJECTED, ReportStatus.DUPLICATE_LINKED, ReportStatus.WITHDRAWN) or report.hide_photo:
                raise NotFound()
            file = report.citizen_photo
        elif payload["kind"] == "evidence":
            evidence = Evidence.objects.select_related("work_order__report").filter(pk=payload["id"]).first()
            if not evidence or not evidence.file:
                raise NotFound()
            is_public = evidence.public and evidence.work_order.report.status == ReportStatus.RESOLVED
            if not is_public and payload.get("issued_for") != "staff":
                raise NotFound()
            file = evidence.file
        else:
            raise NotFound()
        extension = file.name.rsplit(".", 1)[-1].lower()
        content_type = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}.get(extension, "application/octet-stream")
        response = FileResponse(file.open("rb"), content_type=content_type)
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, no-store"
        return response


class StaffReportsView(APIView):
    def get(self, request):
        qs = _staff_report_queryset(request.user)
        status_value = request.query_params.get("status")
        category = request.query_params.get("category")
        organization_id = request.query_params.get("orgId")
        if status_value:
            if status_value not in ReportStatus.values:
                raise ValidationError({"status": "Unknown report status."})
            qs = qs.filter(status=status_value)
        if category:
            if category not in Category.values:
                raise ValidationError({"category": "Unknown service category."})
            qs = qs.filter(category=category)
        if organization_id:
            if request.user.role != User.Role.ADMIN:
                raise PermissionDenied()
            qs = qs.filter(organization_id=organization_id)
        try:
            page = max(1, int(request.query_params.get("page", "1")))
            page_size = min(100, max(1, int(request.query_params.get("pageSize", "100"))))
        except ValueError:
            raise ValidationError({"page": "Page and pageSize must be integers."})
        count = qs.count()
        reports = qs.order_by("-created_at")[(page - 1) * page_size:page * page_size]
        return Response({"count": count, "results": [report_payload(report, request) for report in reports]})


class StaffReportDetailView(APIView):
    def get(self, request, report_id):
        return Response(report_payload(_get_staff_report(request, report_id), request))


class StaffReportActionsView(APIView):
    def post(self, request, report_id):
        report = _get_staff_report(request, report_id)
        action = str(request.data.get("type", ""))
        try:
            updated = transition_report(report, request.user, action, request.data, request)
        except ValueError as exc:
            raise ValidationError({"detail": str(exc)})
        return Response(report_payload(updated, request))


class ResolutionSubmitView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    @transaction.atomic
    def post(self, request, report_id):
        report = _get_staff_report(request, report_id)
        summary = str(request.data.get("summary", "")).strip()
        if len(summary) < 10 or len(summary) > 2000:
            raise ValidationError({"summary": "Use 10 to 2000 characters."})
        evidence_file = request.FILES.get("evidence")
        if not evidence_file:
            raise ValidationError({"evidence": "Upload supporting resolution evidence."})
        validator = ReportSubmissionSerializer(data={
            "title": report.title,
            "category": report.category,
            "description": report.description,
            "area": report.area,
            "photo": evidence_file,
        })
        if not validator.is_valid():
            raise ValidationError({"evidence": validator.errors.get("photo", ["Invalid image."])})
        data = {"type": "submit_resolution", "summary": summary}
        try:
            updated = transition_report(report, request.user, "submit_resolution", data, request)
        except ValueError as exc:
            raise ValidationError({"detail": str(exc)})
        work_order = updated.work_orders.filter(status=WorkOrderStatus.SUBMITTED).order_by("-created_at").first()
        Evidence.objects.create(
            work_order=work_order,
            uploaded_by=request.user,
            file=_sanitize_image(evidence_file, "evidence"),
            public=False,
        )
        return Response(report_payload(updated, request))


class DashboardStatsView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        qs = Report.objects.all()
        days = request.query_params.get("days")
        if days:
            try:
                days_int = int(days)
            except ValueError:
                raise ValidationError({"days": "Must be an integer."})
            if days_int < 1 or days_int > 3650:
                raise ValidationError({"days": "Use a value from 1 to 3650."})
            qs = qs.filter(created_at__gte=timezone.now() - timedelta(days=days_int))
        category = request.query_params.get("category")
        org_id = request.query_params.get("orgId")
        if category:
            qs = qs.filter(category=category)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        total = qs.count()
        by_status = dict(qs.values_list("status").annotate(count=Count("id")).values_list("status", "count"))
        by_category = dict(qs.values_list("category").annotate(count=Count("id")).values_list("category", "count"))
        now = timezone.now()
        overdue = qs.exclude(status__in=[ReportStatus.RESOLVED, ReportStatus.REJECTED, ReportStatus.DUPLICATE_LINKED, ReportStatus.WITHDRAWN]).filter(
            Q(deadline__lt=now) | Q(deadline__isnull=True, created_at__lt=now - timedelta(days=7))
        ).count()
        first_review_values = []
        resolution_values = []
        for report in qs.prefetch_related("history"):
            events = list(report.history.order_by("created_at"))
            review = next((event for event in events if event.new_status == ReportStatus.UNDER_REVIEW), None)
            resolved = next((event for event in events if event.new_status == ReportStatus.RESOLVED), None)
            if review:
                first_review_values.append((review.created_at - report.created_at).total_seconds() / 3600)
            if resolved:
                resolution_values.append((resolved.created_at - report.created_at).total_seconds() / 86400)
        feedback_qs = Feedback.objects.filter(report__in=qs)
        avg_rating = feedback_qs.aggregate(value=Avg("rating"))["value"]
        organizations = []
        for org in Organization.objects.filter(is_active=True).order_by("name"):
            org_reports = qs.filter(organization=org)
            organizations.append({
                "id": org.pk, "name": org.name, "total": org_reports.count(),
                "open": org_reports.exclude(status__in=[ReportStatus.RESOLVED, ReportStatus.REJECTED, ReportStatus.DUPLICATE_LINKED, ReportStatus.WITHDRAWN]).count(),
            })
        return Response({
            "total": total,
            "new": by_status.get(ReportStatus.SUBMITTED, 0),
            "underReview": by_status.get(ReportStatus.UNDER_REVIEW, 0),
            "accepted": by_status.get(ReportStatus.ACCEPTED, 0),
            "inProgress": by_status.get(ReportStatus.IN_PROGRESS, 0),
            "resolved": by_status.get(ReportStatus.RESOLVED, 0),
            "rejected": by_status.get(ReportStatus.REJECTED, 0),
            "overdue": overdue,
            "byStatus": by_status,
            "byCategory": by_category,
            "byOrganization": organizations,
            "averageFirstReviewHours": sum(first_review_values) / len(first_review_values) if first_review_values else None,
            "averageResolutionDays": sum(resolution_values) / len(resolution_values) if resolution_values else None,
            "citizenSatisfaction": avg_rating,
            "feedbackCount": feedback_qs.count(),
            "period": {"days": int(days) if days else None, "from": (now - timedelta(days=int(days))).isoformat() if days else None, "to": now.isoformat()},
        })


class MapPointsView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        qs = Report.objects.exclude(latitude__isnull=True).exclude(longitude__isnull=True)
        for key in ("category", "status", "orgId"):
            value = request.query_params.get(key)
            if value:
                qs = qs.filter(**{"organization_id" if key == "orgId" else key: value})
        return Response([{
            "id": report.pk, "lat": float(report.latitude), "lng": float(report.longitude),
            "category": report.category, "status": report.status,
        } for report in qs.order_by("-created_at")[:1000]])


class OrganizationListCreateView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        return Response(OrganizationSerializer(Organization.objects.prefetch_related("categories").order_by("name"), many=True).data)

    def post(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        serializer = OrganizationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        org = serializer.save()
        log_action(request.user, None, "organization_created", {"organizationId": org.pk}, request)
        return Response(OrganizationSerializer(org).data, status=status.HTTP_201_CREATED)


class OrganizationDetailView(APIView):
    def patch(self, request, organization_id):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        organization = get_object_or_404(Organization, pk=organization_id)
        serializer = OrganizationSerializer(organization, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        changes = serializer.validated_data
        if changes.get("is_active") is False:
            active_statuses = [
                ReportStatus.SUBMITTED, ReportStatus.UNDER_REVIEW, ReportStatus.NEEDS_CLARIFICATION,
                ReportStatus.ACCEPTED, ReportStatus.WORK_PLANNING, ReportStatus.IN_PROGRESS,
                ReportStatus.PENDING_INSPECTION, ReportStatus.MORE_EVIDENCE_REQUIRED, ReportStatus.REOPENED,
            ]
            if Report.objects.filter(organization=organization, status__in=active_statuses).exists():
                raise ValidationError({"isActive": "Reassign or resolve this organization's open reports before deactivating it."})
        updated = serializer.save()
        log_action(request.user, None, "organization_updated", {
            "organizationId": updated.pk,
            "isActive": updated.is_active,
            "categories": list(updated.categories.values_list("code", flat=True)),
        }, request)
        return Response(OrganizationSerializer(updated).data)


class StaffUserListCreateView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        users = User.objects.select_related("organization").order_by("username")
        return Response([_user_data(user) for user in users])

    def post(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        serializer = CreateStaffUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        log_action(request.user, None, "staff_user_created", {"userId": user.pk, "role": user.role}, request)
        return Response(_user_data(user), status=status.HTTP_201_CREATED)


class StaffUserDetailView(APIView):
    def patch(self, request, user_id):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        user = get_object_or_404(User, pk=user_id)
        if not isinstance(request.data.get("isActive"), bool):
            raise ValidationError({"isActive": "Provide a boolean account state."})
        active = request.data["isActive"]
        if not active and user.pk == request.user.pk:
            raise ValidationError({"isActive": "You cannot disable your own account."})
        if not active and user.role == User.Role.ADMIN and User.objects.filter(role=User.Role.ADMIN, is_active=True).count() <= 1:
            raise ValidationError({"isActive": "The last active administrator cannot be disabled."})
        user.is_active = active
        user.save(update_fields=["is_active"])
        log_action(request.user, None, "staff_user_activation_changed", {"userId": user.pk, "isActive": active}, request)
        return Response(_user_data(user))


class NotificationListView(APIView):
    def get(self, request):
        notifications = request.user.notifications.select_related("report").order_by("-created_at")[:100]
        return Response([{
            "id": notification.pk,
            "reportId": notification.report_id,
            "message": notification.message,
            "event": notification.event,
            "readAt": notification.read_at.isoformat() if notification.read_at else None,
            "createdAt": notification.created_at.isoformat(),
        } for notification in notifications])

    def post(self, request, notification_id):
        notification = get_object_or_404(Notification, pk=notification_id, recipient=request.user)
        notification.read_at = timezone.now()
        notification.save(update_fields=["read_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PublicChatView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [PublicThrottle]

    DANGER = re.compile(r"\b(fallen (power )?lines?|live wires?|sparks?|electric shock|fire|flood(ing|ed)?|collaps\w*|injur\w*|emergency)\b", re.I)

    def post(self, request):
        text = str(request.data.get("message", "")).strip()
        if not text or len(text) > 500:
            raise ValidationError({"message": "Enter a question of 1 to 500 characters."})
        if self.DANGER.search(text):
            return Response({"text": "If anyone is in immediate danger, contact local emergency services. Keep away from electrical hazards, flooding and damaged structures; do not attempt repairs. Report the issue to the responsible service provider.", "source": "CivicShield safety guidance"})
        best, score = None, 0
        lowered = text.casefold()
        for source in KnowledgeSource.objects.filter(approved=True, is_active=True):
            keywords = source.keywords if isinstance(source.keywords, list) else []
            candidate = sum(len(word.split()) for word in keywords if isinstance(word, str) and word.casefold() in lowered)
            if candidate > score:
                best, score = source, candidate
        if not best:
            return Response({"text": "I do not have verified information for that question. Please contact the relevant service provider or city administration. You can submit a civic issue report here.", "links": [{"label": "Report an issue", "to": "/report"}]})
        return Response({"text": best.answer, "source": best.source_name})


class AuditLogListView(APIView):
    def get(self, request):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        logs = AuditLog.objects.select_related("actor", "report").order_by("-created_at")[:500]
        return Response([{
            "id": log.pk, "actor": log.actor.username if log.actor else None, "reportId": log.report_id,
            "action": log.action, "details": log.details, "createdAt": log.created_at.isoformat(),
        } for log in logs])


class AdminReportDeleteView(APIView):
    def delete(self, request, report_id):
        if request.user.role != User.Role.ADMIN:
            raise PermissionDenied()
        report = get_object_or_404(Report, pk=report_id)
        if report.status not in (ReportStatus.SUBMITTED, ReportStatus.REJECTED, ReportStatus.WITHDRAWN):
            raise ValidationError("Only unassigned submitted, rejected or withdrawn reports may be deleted.")
        log_action(request.user, report, "report_deleted", {"reportId": report.pk, "previousStatus": report.status}, request)
        report.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

