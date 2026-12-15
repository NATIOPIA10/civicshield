from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from organizations.models import Organization
from workflow.models import ReportStatusHistory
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
