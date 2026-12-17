from decimal import Decimal
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from django.test import TestCase
from django.test import override_settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from PIL import Image
from django.utils import timezone
from common.storage import create_signed_url, delete_image

from accounts.models import User
from organizations.models import Organization
from reports.services import verify_tracking_code
from workflow.models import (
    AuditLog,
    ReportResolution,
    ReportStatusHistory,
)
from .models import Report


class StaffReportApiTests(TestCase):
    def setUp(self):
        self.water = Organization.objects.create(
            name="Water Services",
            category=Organization.Category.WATER,
        )
        self.electricity = Organization.objects.create(
            name="Electricity Services",
            category=Organization.Category.ELECTRICITY,
        )
        self.provider = User.objects.create_user(
            username="water-provider",
            name="Water Provider",
            role=User.Role.PROVIDER,
            organization=self.water,
        )
        self.admin = User.objects.create_user(
            username="city-admin",
            name="City Admin",
            role=User.Role.ADMIN,
        )
        self.own_report = self.create_report("CS-2026-1001", self.water)
        self.other_report = self.create_report("CS-2026-1002", self.electricity)
        self.client = APIClient()

    def create_report(self, report_id, organization):
        return Report.objects.create(
            id=report_id,
            category=organization.category,
            original_category=organization.category,
            description="A service issue that needs attention.",
            area="Central area",
            tracking_code_hash=f"hash-{report_id}",
            organization=organization,
            status=Report.Status.ASSIGNED,
        )

    def test_provider_report_list_is_limited_to_own_organization(self):
        self.client.force_authenticate(self.provider)

        response = self.client.get("/staff/reports")

        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.own_report.id])
        self.assertNotIn("tracking_code_hash", response.data[0])

    def test_provider_cannot_read_other_organizations_report(self):
        self.client.force_authenticate(self.provider)

        response = self.client.get(f"/staff/reports/{self.other_report.id}")

        self.assertEqual(response.status_code, 404)

    def test_admin_review_action_records_previous_and_new_status(self):
        self.own_report.status = Report.Status.SUBMITTED
        self.own_report.save(update_fields=["status"])
        self.client.force_authenticate(self.admin)

        response = self.client.patch(
            f"/staff/reports/{self.own_report.id}",
            {"type": "start_review"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.own_report.refresh_from_db()
        self.assertEqual(self.own_report.status, Report.Status.UNDER_REVIEW)
        history = ReportStatusHistory.objects.get(report=self.own_report)
        self.assertEqual(history.previous_status, Report.Status.SUBMITTED)
        self.assertEqual(history.status, Report.Status.UNDER_REVIEW)
        self.assertEqual(history.actor, self.admin)


class PublicReportSubmissionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.payload = {
            "category": "water",
            "description": "A water pipe has been leaking beside the school since this morning.",
            "area": "School road, near the main gate",
        }

    def test_valid_submission_is_private_and_returns_one_time_tracking_code(self):
        response = self.client.post("/public/reports", self.payload, format="multipart")

        self.assertEqual(response.status_code, 201)
        report = Report.objects.get(pk=response.data["reportId"])
        self.assertEqual(report.status, Report.Status.SUBMITTED)
        self.assertTrue(report.hide_photo)
        self.assertTrue(report.hide_location)
        self.assertTrue(report.hide_description)
        self.assertTrue(report.hide_area)
        self.assertTrue(report.hide_evidence)
        self.assertTrue(
            verify_tracking_code(
                response.data["trackingCode"],
                report.tracking_code_hash,
            )
        )
        self.assertNotEqual(report.tracking_code_hash, response.data["trackingCode"])
        self.assertEqual(ReportStatusHistory.objects.filter(report=report).count(), 1)
        self.assertEqual(AuditLog.objects.filter(report=report, action="report_submitted").count(), 1)
        self.assertIn("submittedAt", response.data)

        tracked = self.client.post(
            "/public/reports/track",
            {
                "reportId": report.id,
                "trackingCode": response.data["trackingCode"],
            },
            format="json",
        )
        self.assertEqual(tracked.status_code, 200)
        self.assertNotIn("trackingCode", tracked.data)
        self.assertNotIn("lat", tracked.data)
        self.assertNotIn("lng", tracked.data)

    def test_submission_persists_the_selected_map_coordinates(self):
        response = self.client.post(
            "/public/reports",
            {
                **self.payload,
                "lat": "6.408900",
                "lng": "38.310000",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, 201)
        report = Report.objects.get(pk=response.data["reportId"])
        self.assertEqual(report.latitude, Decimal("6.408900"))
        self.assertEqual(report.longitude, Decimal("38.310000"))
        self.assertEqual(report.description, self.payload["description"])
        self.assertEqual(report.area, self.payload["area"])

    def test_invalid_description_location_and_partial_coordinates_are_rejected(self):
        for invalid_payload in (
            {**self.payload, "description": "   "},
            {**self.payload, "description": "Too short"},
            {**self.payload, "area": "   "},
            {**self.payload, "lat": "6.4"},
        ):
            with self.subTest(payload=invalid_payload):
                response = self.client.post(
                    "/public/reports",
                    invalid_payload,
                    format="multipart",
                )
                self.assertEqual(response.status_code, 400)

    @patch("reports.views.upload_image", return_value="reports/private-test.jpg")
    def test_photo_submission_remains_private(self, upload_image):
        buffer = BytesIO()
        Image.new("RGB", (4, 4), "white").save(buffer, format="JPEG")
        image = SimpleUploadedFile(
            "issue.jpg",
            buffer.getvalue(),
            content_type="image/jpeg",
        )
        response = self.client.post(
            "/public/reports",
            {**self.payload, "photo": image},
            format="multipart",
        )

        self.assertEqual(response.status_code, 201)
        upload_image.assert_called_once()
        report = Report.objects.get(pk=response.data["reportId"])
        self.assertEqual(report.citizen_photo_path, "reports/private-test.jpg")
        self.assertTrue(report.hide_photo)
        self.assertTrue(report.hide_evidence)

    @override_settings(DEBUG=False, SUPABASE_URL="", SUPABASE_SECRET_KEY="")
    def test_missing_private_photo_storage_does_not_create_a_report(self):
        buffer = BytesIO()
        Image.new("RGB", (4, 4), "white").save(buffer, format="JPEG")
        image = SimpleUploadedFile(
            "issue.jpg",
            buffer.getvalue(),
            content_type="image/jpeg",
        )

        response = self.client.post(
            "/public/reports",
            {**self.payload, "photo": image},
            format="multipart",
        )

        self.assertEqual(response.status_code, 503)
        self.assertEqual(Report.objects.count(), 0)

    def test_debug_photo_submission_uses_private_local_storage(self):
        buffer = BytesIO()
        Image.new("RGB", (4, 4), "white").save(buffer, format="JPEG")
        image = SimpleUploadedFile(
            "issue.jpg",
            buffer.getvalue(),
            content_type="image/jpeg",
        )

        with TemporaryDirectory() as directory:
            with override_settings(
                DEBUG=True,
                BASE_DIR=Path(directory),
                SUPABASE_URL="",
                SUPABASE_SECRET_KEY="",
            ):
                response = self.client.post(
                    "/public/reports",
                    {**self.payload, "photo": image},
                    format="multipart",
                )

                self.assertEqual(response.status_code, 201)
                report = Report.objects.get(pk=response.data["reportId"])
                self.assertTrue(report.citizen_photo_path.startswith("local-dev/reports/"))
                stored_file = (
                    Path(directory)
                    / ".private-uploads"
                    / Path(*report.citizen_photo_path.split("/", 1)[1].split("/"))
                )
                self.assertTrue(stored_file.is_file())
                self.assertIsNone(create_signed_url(report.citizen_photo_path))
                self.assertNotIn("citizen_photo_path", response.data)

                delete_image(report.citizen_photo_path)
                self.assertFalse(stored_file.exists())

    def test_invalid_tracking_code_does_not_reveal_report(self):
        created = self.client.post("/public/reports", self.payload, format="multipart")
        response = self.client.post(
            "/public/reports/track",
            {
                "reportId": created.data["reportId"],
                "trackingCode": "AAAA-BBBB",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.data, {"detail": "Report not found."})

    @patch("reports.views.create_signed_url", return_value="https://storage.example/signed-evidence")
    def test_tracking_returns_credential_gated_status_updates_and_approved_evidence(self, create_signed_url):
        created = self.client.post("/public/reports", self.payload, format="multipart")
        report = Report.objects.get(pk=created.data["reportId"])
        organization = Organization.objects.create(
            name="Dilla Water Service",
            category=Organization.Category.WATER,
        )
        report.organization = organization
        report.status = Report.Status.CLOSED
        report.save()
        reviewed_at = timezone.now()
        resolution = ReportResolution.objects.create(
            report=report,
            summary="The damaged pipe section was replaced and the water supply restored.",
            evidence_path="reports/private-resolution.jpg",
            review_status=ReportResolution.ReviewStatus.APPROVED,
            reviewed_at=reviewed_at,
        )
        for state in (
            Report.Status.UNDER_REVIEW,
            Report.Status.ASSIGNED,
            Report.Status.IN_PROGRESS,
            Report.Status.RESOLUTION_SUBMITTED,
            Report.Status.CLOSED,
        ):
            ReportStatusHistory.objects.create(report=report, status=state)

        tracked = self.client.post(
            "/public/reports/track",
            {
                "reportId": report.id,
                "trackingCode": created.data["trackingCode"],
            },
            format="json",
        )

        self.assertEqual(tracked.status_code, 200)
        self.assertEqual(tracked.data["status"], Report.Status.CLOSED)
        self.assertEqual(tracked.data["organizationName"], organization.name)
        self.assertEqual(tracked.data["resolution"], resolution.summary)
        self.assertEqual(tracked.data["resolutionDate"], reviewed_at.isoformat())
        self.assertEqual(tracked.data["evidenceUrl"], "https://storage.example/signed-evidence")
        self.assertEqual(tracked.data["timeline"][-1]["status"], Report.Status.CLOSED)
        self.assertTrue(tracked.data["timeline"][-1]["description"])
        self.assertNotIn("trackingCode", tracked.data)
        self.assertNotIn("latitude", tracked.data)
        self.assertNotIn("longitude", tracked.data)
        self.assertNotIn("internal_notes", tracked.data)
        create_signed_url.assert_called_once_with(resolution.evidence_path)

    def test_tracking_does_not_expose_unapproved_resolution_evidence(self):
        created = self.client.post("/public/reports", self.payload, format="multipart")
        report = Report.objects.get(pk=created.data["reportId"])
        report.status = Report.Status.RESOLUTION_SUBMITTED
        report.save()
        ReportResolution.objects.create(
            report=report,
            summary="Work has been submitted for inspection.",
            evidence_path="reports/unapproved-resolution.jpg",
        )

        with patch("reports.views.create_signed_url") as create_signed_url:
            tracked = self.client.post(
                "/public/reports/track",
                {
                    "reportId": report.id,
                    "trackingCode": created.data["trackingCode"],
                },
                format="json",
            )

        self.assertEqual(tracked.status_code, 200)
        self.assertIsNone(tracked.data["resolution"])
        self.assertIsNone(tracked.data["evidenceUrl"])
        create_signed_url.assert_not_called()
