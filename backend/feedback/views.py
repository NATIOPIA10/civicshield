from django.db import IntegrityError, transaction
from drf_spectacular.utils import extend_schema, OpenApiResponse
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from reports.models import Report
from reports.services import verify_tracking_code

from .models import ReportFeedback
from .serializers import FeedbackCreateSerializer


class PublicFeedbackCreateView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    @extend_schema(
        request=FeedbackCreateSerializer,
        responses={
            204: OpenApiResponse(description="Feedback submitted successfully."),
            400: OpenApiResponse(description="Invalid feedback data."),
            404: OpenApiResponse(description="Report not found or tracking code is invalid."),
            409: OpenApiResponse(description="Feedback cannot be submitted or was already submitted."),
        },
        description="Submit feedback for a resolved report using its report ID and tracking code. Feedback can only be submitted once.",
        tags=["public - feedback"],
        operation_id="public_feedback_create",
    )
    def post(self, request):
        serializer = FeedbackCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        report = Report.objects.filter(
            pk=data["reportId"]
        ).first()

        if report is None:
            verify_tracking_code(data["trackingCode"], "0" * 64)
            raise NotFound("Report not found.")

        if not verify_tracking_code(
            data["trackingCode"],
            report.tracking_code_hash,
        ):
            raise NotFound("Report not found.")

        if report.status != Report.Status.CLOSED:
            return Response(
                {"detail": "Feedback can only be submitted for resolved reports."},
                status=status.HTTP_409_CONFLICT,
            )

        try:
            with transaction.atomic():
                ReportFeedback.objects.create(
                    report=report,
                    rating=data["rating"],
                    comment=data.get("comment", ""),
                )
        except IntegrityError:
            return Response(
                {"detail": "Feedback has already been submitted."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(status=status.HTTP_204_NO_CONTENT)