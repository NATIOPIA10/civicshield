from decimal import Decimal
from datetime import datetime, timedelta, timezone as datetime_timezone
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

    def test_management_date_presets_use_dilla_dates_and_monday_weeks(self):
        fixed_now = datetime(2026, 6, 17, 7, 0, tzinfo=datetime_timezone.utc)
        report_dates = {
            "TODAY": datetime(2026, 6, 17, 0, 1),
            "YESTERDAY": datetime(2026, 6, 16, 23, 59),
            "WEEK-MONDAY": datetime(2026, 6, 15, 12),
            "LAST-WEEK": datetime(2026, 6, 14, 12),
            "MONTH-FIRST": datetime(2026, 6, 1, 12),
            "LAST-MONTH": datetime(2026, 5, 31, 12),
            "YEAR-FIRST": datetime(2026, 1, 1, 12),
            "LAST-YEAR": datetime(2025, 12, 31, 12),
        }
        for suffix, submitted_at in report_dates.items():
            report = self.create_report(f"CS-{suffix}", self.water)
            with timezone.override("Africa/Addis_Ababa"):
                local_time = timezone.make_aware(submitted_at)
                Report.objects.filter(pk=report.pk).update(submitted_at=local_time)
        Report.objects.filter(pk__in=[self.own_report.pk, self.other_report.pk]).update(
            submitted_at=timezone.make_aware(datetime(2024, 1, 1))
        )

        expected = {
            "today": {"CS-TODAY"},
            "yesterday": {"CS-YESTERDAY"},
            "this_week": {"CS-TODAY", "CS-YESTERDAY", "CS-WEEK-MONDAY"},
            "last_week": {"CS-LAST-WEEK"},
            "this_month": {
                "CS-TODAY",
                "CS-YESTERDAY",
                "CS-WEEK-MONDAY",
                "CS-LAST-WEEK",
                "CS-MONTH-FIRST",
            },
            "last_month": {"CS-LAST-MONTH"},
            "this_year": {
                "CS-TODAY",
                "CS-YESTERDAY",
                "CS-WEEK-MONDAY",
                "CS-LAST-WEEK",
                "CS-MONTH-FIRST",
                "CS-LAST-MONTH",
                "CS-YEAR-FIRST",
            },
            "last_year": {"CS-LAST-YEAR"},
        }
        self.client.force_authenticate(self.admin)
        with timezone.override("Africa/Addis_Ababa"), patch(
            "reports.views.timezone.now",
            return_value=fixed_now,
        ):
            for preset, report_ids in expected.items():
                with self.subTest(preset=preset):
                    response = self.client.get(
                        "/staff/reports",
                        {"manage": "1", "date_preset": preset},
                    )
                    self.assertEqual(response.status_code, 200)
                    self.assertEqual(
                        {item["id"] for item in response.data["results"]},
                        report_ids,
                    )

    def test_management_calendar_filters_and_scopes_available_years(self):
        calendar_reports = [
            ("CS-CAL-0315", datetime(2025, 3, 15, 0, 1), self.water, Report.Status.ASSIGNED),
            ("CS-CAL-0331", datetime(2025, 3, 31, 11), self.water, Report.Status.CLOSED),
            ("CS-CAL-0401", datetime(2025, 4, 1, 11), self.water, Report.Status.ASSIGNED),
            ("CS-CAL-2024", datetime(2024, 5, 1, 11), self.electricity, Report.Status.ASSIGNED),
        ]
        for report_id, submitted_at, organization, report_status in calendar_reports:
            report = self.create_report(report_id, organization)
            with timezone.override("Africa/Addis_Ababa"):
                local_time = timezone.make_aware(submitted_at)
                Report.objects.filter(pk=report.pk).update(
                    submitted_at=local_time,
                    status=report_status,
                )
        with timezone.override("Africa/Addis_Ababa"):
            Report.objects.filter(pk=self.own_report.pk).update(
                submitted_at=timezone.make_aware(datetime(2026, 1, 1, 11))
            )
            Report.objects.filter(pk=self.other_report.pk).update(
                submitted_at=timezone.make_aware(datetime(2024, 1, 1, 11))
            )

        self.client.force_authenticate(self.admin)
        requests = (
            ({"year": "2025"}, {"CS-CAL-0315", "CS-CAL-0331", "CS-CAL-0401"}),
            ({"year": "2025", "month": "3"}, {"CS-CAL-0315", "CS-CAL-0331"}),
            ({"year": "2025", "month": "3", "day": "15"}, {"CS-CAL-0315"}),
            ({"date": "2025-03-15"}, {"CS-CAL-0315"}),
            ({"week_of": "2025-03-16"}, {"CS-CAL-0315"}),
            (
                {
                    "year": "2025",
                    "month": "3",
                    "status": Report.Status.CLOSED,
                    "category": Report.Category.WATER,
                    "search": "service issue",
                },
                {"CS-CAL-0331"},
            ),
            ({"date": "2025-03-16"}, set()),
        )
        for filters, expected_ids in requests:
            with self.subTest(filters=filters):
                response = self.client.get("/staff/reports", {"manage": "1", **filters})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(
                    {item["id"] for item in response.data["results"]},
                    expected_ids,
                )
                self.assertEqual(response.data["count"], len(expected_ids))
                self.assertEqual(
                    response.data["availableYears"],
                    [2026, 2025, 2024],
                )
                if filters.get("month"):
                    expected_dates = ["2025-03-15"] if filters.get("day") else (
                        ["2025-03-31"]
                        if filters.get("status")
                        else ["2025-03-15", "2025-03-31"]
                    )
                    self.assertEqual(
                        response.data["reportDates"],
                        expected_dates,
                    )

        self.client.force_authenticate(self.provider)
        scoped_years = self.client.get("/staff/reports", {"manage": "1", "year": "2024"})
        self.assertEqual(scoped_years.status_code, 200)
        self.assertEqual(scoped_years.data["count"], 0)
        self.assertEqual(scoped_years.data["availableYears"], [2026, 2025])

    def test_management_calendar_rejects_invalid_or_conflicting_dates(self):
        self.client.force_authenticate(self.admin)
        invalid_filters = (
            {"date": "2025-02-30"},
            {"week_of": "not-a-date"},
            {"year": "2025", "month": "13"},
            {"month": "3"},
            {"year": "2025", "month": "2", "day": "30"},
            {"year": "2025", "day": "15"},
            {"year": "2025", "date": "2025-03-01"},
            {"date": "2025-03-01", "date_preset": "all"},
        )
        for filters in invalid_filters:
            with self.subTest(filters=filters):
                response = self.client.get("/staff/reports", {"manage": "1", **filters})
                self.assertEqual(response.status_code, 400)

    def test_management_day_filter_accepts_leap_day_and_rejects_invalid_leap_day(self):
        leap_report = self.create_report("CS-CAL-LEAP", self.water)
        with timezone.override("Africa/Addis_Ababa"):
            Report.objects.filter(pk=leap_report.pk).update(
                submitted_at=timezone.make_aware(datetime(2024, 2, 29, 11))
            )
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            "/staff/reports",
            {"manage": "1", "year": "2024", "month": "2", "day": "29"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data["results"]], [leap_report.id])

        invalid_date = self.client.get(
            "/staff/reports",
            {"manage": "1", "year": "2025", "month": "2", "day": "29"},
        )
        self.assertEqual(invalid_date.status_code, 400)

    def test_management_custom_range_search_sort_and_pagination(self):
        first = self.create_report("CS-MATCH-001", self.water)
        second = self.create_report("CS-MATCH-002", self.water)
        third = self.create_report("CS-OTHER-003", self.electricity)
        first.submitted_at = timezone.now() - timedelta(days=2)
        second.submitted_at = timezone.now() - timedelta(days=1)
        third.submitted_at = timezone.now()
        Report.objects.bulk_update([first, second, third], ["submitted_at"])
        self.client.force_authenticate(self.admin)

        response = self.client.get(
            "/staff/reports",
            {
                "manage": "1",
                "date_preset": "custom",
                "start_date": (timezone.localdate() - timedelta(days=2)).isoformat(),
                "end_date": (timezone.localdate() - timedelta(days=1)).isoformat(),
                "search": "match",
                "status": Report.Status.ASSIGNED,
                "category": Report.Category.WATER,
                "institution": str(self.water.pk),
                "location": "central",
                "ordering": "-submitted_at",
                "page": "1",
                "page_size": "1",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(response.data["totalPages"], 2)
        self.assertEqual(response.data["results"][0]["id"], second.id)
        self.assertNotIn("photoData", response.data["results"][0])
        self.assertNotIn("tracking_code_hash", response.data["results"][0])
        self.assertEqual(response.data["summary"]["assigned"], 2)

        second_page = self.client.get(
            "/staff/reports",
            {
                "manage": "1",
                "date_preset": "custom",
                "start_date": (timezone.localdate() - timedelta(days=2)).isoformat(),
                "end_date": (timezone.localdate() - timedelta(days=1)).isoformat(),
                "search": "match",
                "status": Report.Status.ASSIGNED,
                "category": Report.Category.WATER,
                "institution": str(self.water.pk),
                "location": "central",
                "ordering": "-submitted_at",
                "page": "2",
                "page_size": "1",
            },
        )
        self.assertEqual(second_page.data["results"][0]["id"], first.id)

    def test_management_rejects_invalid_date_ranges_and_preserves_provider_scope(self):
        self.client.force_authenticate(self.admin)
        for params in (
            {"date_preset": "unknown"},
            {"date_preset": "custom", "start_date": "2026-06-20", "end_date": "2026-06-01"},
            {"date_preset": "custom", "start_date": "not-a-date", "end_date": "2026-06-20"},
        ):
            with self.subTest(params=params):
                response = self.client.get("/staff/reports", {"manage": "1", **params})
                self.assertEqual(response.status_code, 400)

        self.client.force_authenticate(self.provider)
        response = self.client.get(
            "/staff/reports",
            {"manage": "1", "institution": str(self.electricity.pk)},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["results"], [])

    def test_management_search_and_empty_pages(self):
        self.client.force_authenticate(self.admin)
        response = self.client.get(
            "/staff/reports",
            {"manage": "1", "search": "CS-2026-1001"},
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data["results"]], [self.own_report.id])

        empty_page = self.client.get(
            "/staff/reports",
            {"manage": "1", "search": "no matching report"},
        )
        self.assertEqual(empty_page.data["count"], 0)
        self.assertEqual(empty_page.data["results"], [])
        self.assertEqual(empty_page.data["totalPages"], 0)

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
        self.assertEqual(tracked.data["description"], "")
        self.assertEqual(tracked.data["area"], "Dilla City")

        admin = User.objects.create_user(
            username="privacy-admin",
            name="Privacy Admin",
            role=User.Role.ADMIN,
        )
        self.client.force_authenticate(admin)
        visibility_response = self.client.patch(
            f"/staff/reports/{report.id}",
            {
                "type": "set_visibility",
                "hideDescription": False,
                "hideArea": False,
            },
            format="json",
        )
        self.assertEqual(visibility_response.status_code, 200)
        self.assertFalse(visibility_response.data["hideDescription"])
        self.assertFalse(visibility_response.data["hideArea"])
        self.client.force_authenticate(user=None)
        revealed = self.client.post(
            "/public/reports/track",
            {
                "reportId": report.id,
                "trackingCode": response.data["trackingCode"],
            },
            format="json",
        )
        self.assertEqual(revealed.data["description"], self.payload["description"])
        self.assertEqual(revealed.data["area"], self.payload["area"])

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

        with patch("reports.views.create_signed_url") as hidden_signed_url:
            hidden = self.client.post(
                "/public/reports/track",
                {
                    "reportId": report.id,
                    "trackingCode": created.data["trackingCode"],
                },
                format="json",
            )
        self.assertEqual(hidden.status_code, 200)
        self.assertIsNone(hidden.data["evidenceUrl"])
        hidden_signed_url.assert_not_called()

        report.hide_evidence = False
        report.save(update_fields=["hide_evidence"])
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
