import logging
from drf_spectacular.utils import extend_schema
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

from common.storage import upload_image, delete_image
from workflow.models import ReportResolution

from .models import Report
from .serializers import (
    PublicReportCreateSerializer,
    TrackRequestSerializer,
    PublicReportCreateResponseSerializer,
    PublicReportTrackResponseSerializer,
)
from .services import (
    create_report_with_tracking_code,
    verify_tracking_code,
)


logger = logging.getLogger(__name__)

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
        serializer.is_valid(raise_exception=True)

        report_data = serializer.validated_data.copy()
        photo = report_data.pop("photo", None)

        photo_path = None

        if photo:
            try:
                photo_path = upload_image(photo)
            except ValueError as exc:
                raise ValidationError({"photo": str(exc)})
            except Exception as exc:
                logger.exception("Citizen photo upload failed.")
                raise APIException(
                    "Photo upload failed. Please try again."
                ) from exc

        category = report_data["category"]

        report_data["original_category"] = category
        report_data["citizen_photo_path"] = photo_path

        try:
            report, tracking_code = create_report_with_tracking_code(
                **report_data
            )
        except Exception:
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
        "submitted": "Submitted",
        "under_review": "Under Review",
        "incomplete": "More Information Needed",
        "duplicate": "Duplicate",
        "assigned": "Assigned",
        "in_progress": "Work in Progress",
        "resolution_submitted": "Resolution Submitted",
        "returned": "Returned for Further Work",
        "closed": "Resolved",
    }

    def post(self, request):
        serializer = TrackRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        report_id = serializer.validated_data["reportId"]
        tracking_code = serializer.validated_data["trackingCode"]

        report = Report.objects.filter(pk=report_id).first()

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
                "label": self.STATUS_LABELS.get(
                    item.status,
                    item.status.replace("_", " ").title(),
                ),
                "at": item.created_at.isoformat(),
            }
            for item in report.status_history.all()
        ]

        resolution_text = None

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

        return Response(
            {
                "id": report.id,
                "category": report.category,
                "description": report.description,
                "area": report.area,
                "submittedAt": report.submitted_at.isoformat(),
                "statusLabel": self.STATUS_LABELS.get(
                    report.status,
                    report.status.replace("_", " ").title(),
                ),
                "isResolved": report.status == Report.Status.CLOSED,
                "timeline": timeline,
                "resolution": resolution_text,
                "categoryChanged": (
                    report.category != report.original_category
                ),
                "feedbackGiven": hasattr(report, "feedback"),
            },
            status=status.HTTP_200_OK,
        )