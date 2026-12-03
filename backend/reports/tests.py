from io import BytesIO
from datetime import timedelta
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core import signing
from django.test import override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken
from .models import AuditLog, Category, Evidence, Organization, PublicAnnouncement, Report, ServiceCategory, StatusHistory, User


_png_buffer = BytesIO()
Image.new("RGB", (4, 4), (30, 120, 80)).save(_png_buffer, format="PNG")
PNG = _png_buffer.getvalue()


@override_settings(
    MEDIA_ROOT="C:/Temp/civicshield-test-uploads",
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    REST_FRAMEWORK={
        "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
        "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
        "DEFAULT_THROTTLE_RATES": {"public": "1000/min", "login": "1000/min"},
        "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
        "EXCEPTION_HANDLER": "reports.exceptions.api_exception_handler",
    },
)
class CivicShieldApiTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.categories = {
            code: ServiceCategory.objects.get(code=code)
            for code, label in Category.choices
        }
        self.water = Organization.objects.create(name="Water Service")
        self.water.categories.add(self.categories[Category.WATER])
        self.electric = Organization.objects.create(name="Electric Service")
        self.electric.categories.add(self.categories[Category.ELECTRICITY])
        self.admin = User.objects.create_user(username="city-admin", password="secure-demo-pass-123", role=User.Role.ADMIN)
        self.provider = User.objects.create_user(username="water-team", password="secure-provider-pass-123", role=User.Role.PROVIDER, organization=self.water)
        self.other_provider = User.objects.create_user(username="electric-team", password="secure-electric-pass-123", role=User.Role.PROVIDER, organization=self.electric)

    def token_for(self, user):
        token = RefreshToken.for_user(user).access_token
        return {"HTTP_AUTHORIZATION": f"Bearer {token}"}

    def submit(self):
        response = self.client.post("/api/public/reports", {
            "title": "Water pipe leak",
            "category": Category.WATER,
            "description": "A water pipe has been leaking beside the market since this morning.",
            "area": "Main market road",
            "lat": "6.408900",
            "lng": "38.310000",
        }, format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def test_public_report_has_secure_tracking_and_allowlisted_response(self):
        created = self.submit()
        report = Report.objects.get(pk=created["reportId"])
        self.assertNotEqual(report.tracking_hash, created["trackingCode"])
        tracked = self.client.post(
            "/api/public/reports/track",
            {"reportId": created["reportId"], "trackingCode": created["trackingCode"]},
            format="json",
        )
        self.assertEqual(tracked.status_code, 200, tracked.data)
        report_payload = tracked.data
        self.assertNotIn("trackingCode", report_payload)
        self.assertEqual(report_payload["title"], "Water pipe leak")
        self.assertEqual(report_payload["statusLabel"], "Received")
        self.assertEqual(self.client.post(
            "/api/public/reports/track",
            {"reportId": created["reportId"], "trackingCode": "WRONG-CODE"},
            format="json",
        ).status_code, 404)
        notifications = self.client.get("/api/staff/notifications", **self.token_for(self.admin))
        self.assertEqual(notifications.status_code, 200)
        self.assertEqual(notifications.data[0]["event"], "new_report")
        marked = self.client.post(
            f"/api/staff/notifications/{notifications.data[0]['id']}/read",
            **self.token_for(self.admin),
        )
        self.assertEqual(marked.status_code, 204)

    def test_provider_only_sees_reports_owned_by_its_organization(self):
        created = self.submit()
        report = Report.objects.get(pk=created["reportId"])
        report.organization = self.water
        report.save(update_fields=["organization"])
        list_response = self.client.get("/api/staff/reports", **self.token_for(self.other_provider))
        self.assertEqual(list_response.status_code, 200)
        self.assertEqual(list_response.data["count"], 0)
        detail = self.client.get(f"/api/staff/reports/{report.pk}", **self.token_for(self.other_provider))
        self.assertEqual(detail.status_code, 404)

    def test_public_issue_endpoint_returns_only_aggregate_data(self):
        created = self.submit()
        report = Report.objects.get(pk=created["reportId"])
        report.status = "accepted"
        report.save(update_fields=["status"])

        response = self.client.get("/api/public/issues")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(set(response.data), {"stats", "byCategory"})
        self.assertEqual(response.data["stats"], {
            "reported": 1,
            "underReview": 1,
            "beingFixed": 0,
            "solved": 0,
        })
        self.assertEqual(response.data["byCategory"], {Category.WATER: 1})
        self.assertNotIn(report.pk, str(response.data))
        self.assertNotIn("coordinates", str(response.data))
        self.assertNotIn("description", str(response.data))

    def test_public_issue_status_groups_are_disjoint_and_sum_to_total(self):
        public_statuses = ["accepted", "work_planning", "resolved"]
        private_statuses = ["submitted", "needs_clarification", "rejected", "duplicate_linked", "withdrawn"]
        for status in public_statuses + private_statuses:
            created = self.submit()
            Report.objects.filter(pk=created["reportId"]).update(status=status)

        response = self.client.get("/api/public/issues")

        self.assertEqual(response.status_code, 200, response.data)
        stats = response.data["stats"]
        self.assertEqual(stats, {
            "reported": 3,
            "underReview": 1,
            "beingFixed": 1,
            "solved": 1,
        })
        self.assertEqual(stats["underReview"] + stats["beingFixed"] + stats["solved"], stats["reported"])
        self.assertEqual(response.data["byCategory"], {Category.WATER: 3})

    def test_public_announcements_only_include_published_current_items(self):
        now = timezone.now()
        PublicAnnouncement.objects.create(title="Draft", body="Private draft", published_at=now)
        PublicAnnouncement.objects.create(
            title="Future", body="Not live", is_published=True, published_at=now + timedelta(days=1)
        )
        PublicAnnouncement.objects.create(
            title="Current", body="Approved public notice", is_published=True, published_at=now
        )

        response = self.client.get("/api/public/announcements")

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([item["title"] for item in response.data], ["Current"])
        self.assertEqual(response.data[0]["body"], "Approved public notice")

    def test_only_administrators_can_manage_announcements(self):
        created = self.client.post(
            "/api/admin/announcements",
            {"title": "Water service update", "body": "Approved service notice.", "isPublished": True},
            format="json",
            **self.token_for(self.admin),
        )
        self.assertEqual(created.status_code, 201, created.data)
        self.assertTrue(created.data["publishedAt"])
        self.assertEqual(
            self.client.get("/api/public/announcements").data[0]["title"],
            "Water service update",
        )
        self.assertEqual(
            self.client.get("/api/admin/announcements", **self.token_for(self.provider)).status_code,
            403,
        )
        unpublished = self.client.patch(
            f"/api/admin/announcements/{created.data['id']}",
            {"isPublished": False},
            format="json",
            **self.token_for(self.admin),
        )
        self.assertEqual(unpublished.status_code, 200, unpublished.data)
        self.assertFalse(unpublished.data["isPublished"])
        self.assertIsNone(unpublished.data["publishedAt"])
        self.assertEqual(self.client.get("/api/public/announcements").data, [])
        self.assertTrue(AuditLog.objects.filter(action="public_announcement_created").exists())

    def test_clarification_is_private_until_requested_and_citizen_can_respond(self):
        created = self.submit()
        report_id = created["reportId"]
        admin_auth = self.token_for(self.admin)
        self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "start_review"}, format="json", **admin_auth)
        request = self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "request_clarification", "reason": "Please identify the nearest building."},
            format="json",
            **admin_auth,
        )
        self.assertEqual(request.status_code, 200, request.data)
        tracked = self.client.post(
            "/api/public/reports/track",
            {"reportId": report_id, "trackingCode": created["trackingCode"]},
            format="json",
        )
        self.assertTrue(tracked.data["canRespond"])
        self.assertEqual(tracked.data["clarificationRequest"], "Please identify the nearest building.")
        reply = self.client.post(
            "/api/public/reports/clarification",
            {"reportId": report_id, "trackingCode": created["trackingCode"], "message": "The issue is beside the south entrance."},
            format="json",
        )
        self.assertEqual(reply.status_code, 200, reply.data)
        report = Report.objects.get(pk=report_id)
        self.assertEqual(report.status, "under_review")
        self.assertEqual(report.citizen_replies.count(), 1)

    def test_full_review_assignment_evidence_approval_feedback_and_audit(self):
        created = self.submit()
        report_id = created["reportId"]
        admin_auth = self.token_for(self.admin)
        provider_auth = self.token_for(self.provider)

        review = self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "start_review"}, format="json", **admin_auth)
        self.assertEqual(review.status_code, 200, review.data)
        accepted = self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "accept"}, format="json", **admin_auth)
        self.assertEqual(accepted.status_code, 200, accepted.data)
        assigned = self.client.post(f"/api/staff/reports/{report_id}/actions", {
            "type": "assign", "orgId": self.water.pk,
            "description": "Inspect and repair the reported pipe leak.",
            "priority": "high",
        }, format="json", **admin_auth)
        self.assertEqual(assigned.status_code, 200, assigned.data)
        self.assertEqual(assigned.data["status"], "work_planning")

        started = self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "start_work"}, format="json", **provider_auth)
        self.assertEqual(started.status_code, 200, started.data)
        progress = self.client.post(f"/api/staff/reports/{report_id}/actions", {
            "type": "progress", "text": "The crew inspected the damaged connection.",
        }, format="json", **provider_auth)
        self.assertEqual(progress.status_code, 200, progress.data)
        missing_evidence = self.client.post(
            f"/api/staff/reports/{report_id}/resolution",
            {"summary": "The damaged pipe connection has been replaced."},
            format="multipart",
            **provider_auth,
        )
        self.assertEqual(missing_evidence.status_code, 400)
        submitted = self.client.post(
            f"/api/staff/reports/{report_id}/resolution",
            {"summary": "The damaged pipe connection has been replaced.", "evidence": SimpleUploadedFile("repair.png", PNG, content_type="image/png")},
            format="multipart",
            **provider_auth,
        )
        self.assertEqual(submitted.status_code, 200, submitted.data)
        self.assertEqual(submitted.data["status"], "pending_inspection")
        evidence = Evidence.objects.get(work_order__report_id=report_id)
        self.assertFalse(evidence.public)
        public_file_token = signing.dumps(
            {"kind": "evidence", "id": str(evidence.pk), "issued_for": "public"},
            salt="civicshield-file",
            compress=True,
        )
        self.assertEqual(
            self.client.get("/api/files/download", {"token": public_file_token}).status_code,
            404,
        )
        approved = self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "approve"}, format="json", **admin_auth)
        self.assertEqual(approved.status_code, 200, approved.data)
        self.assertEqual(approved.data["status"], "resolved")
        evidence.refresh_from_db()
        self.assertFalse(evidence.public)
        self.assertEqual(
            self.client.get("/api/files/download", {"token": public_file_token}).status_code,
            404,
        )
        published = self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "set_visibility", "hideEvidence": False},
            format="json",
            **admin_auth,
        )
        self.assertEqual(published.status_code, 200, published.data)
        evidence.refresh_from_db()
        self.assertTrue(evidence.public)
        self.assertEqual(
            self.client.get("/api/files/download", {"token": public_file_token}).status_code,
            200,
        )

        tracked = self.client.post(
            "/api/public/reports/track",
            {"reportId": report_id, "trackingCode": created["trackingCode"]},
            format="json",
        )
        self.assertEqual(tracked.status_code, 200)
        self.assertTrue(tracked.data["isResolved"])
        self.assertEqual(tracked.data["resolution"], "The damaged pipe connection has been replaced.")
        feedback = self.client.post(
            "/api/public/reports/feedback",
            {"reportId": report_id, "trackingCode": created["trackingCode"], "rating": 5},
            format="json",
        )
        self.assertEqual(feedback.status_code, 204)
        self.assertEqual(StatusHistory.objects.filter(report_id=report_id).count(), 7)
        self.assertTrue(AuditLog.objects.filter(report_id=report_id, action="status_changed").exists())
        dashboard = self.client.get("/api/staff/dashboard/stats", **admin_auth)
        self.assertEqual(dashboard.status_code, 200, dashboard.data)
        self.assertEqual(dashboard.data["total"], 1)
        self.assertEqual(dashboard.data["resolved"], 1)
        self.assertEqual(dashboard.data["citizenSatisfaction"], 5.0)
        self.assertEqual(dashboard.data["byOrganization"][0]["open"], 0)

    def test_provider_cannot_assign_or_approve_and_bad_upload_is_rejected(self):
        created = self.submit()
        report_id = created["reportId"]
        report = Report.objects.get(pk=report_id)
        report.organization = self.water
        report.save(update_fields=["organization"])
        invalid_transition = self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "approve"},
            format="json",
            **self.token_for(self.admin),
        )
        self.assertEqual(invalid_transition.status_code, 409)
        response = self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "start_review"},
            format="json",
            **self.token_for(self.provider),
        )
        self.assertEqual(response.status_code, 403)

        invalid = self.client.post("/api/public/reports", {
            "title": "Invalid file report",
            "category": Category.WATER,
            "description": "A water pipe has been leaking beside the market since this morning.",
            "area": "Main market road",
            "photo": SimpleUploadedFile("fake.png", b"not an image", content_type="image/png"),
        }, format="multipart")
        self.assertEqual(invalid.status_code, 400)

    def test_category_change_cancels_mismatched_work_and_returns_report_for_review(self):
        created = self.submit()
        report_id = created["reportId"]
        admin_auth = self.token_for(self.admin)
        provider_auth = self.token_for(self.provider)
        self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "start_review"}, format="json", **admin_auth)
        self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "accept"}, format="json", **admin_auth)
        self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "assign", "orgId": self.water.pk, "description": "Inspect the leak."},
            format="json",
            **admin_auth,
        )
        self.client.post(f"/api/staff/reports/{report_id}/actions", {"type": "start_work"}, format="json", **provider_auth)
        changed = self.client.post(
            f"/api/staff/reports/{report_id}/actions",
            {"type": "change_category", "category": Category.ELECTRICITY, "reason": "Electrical fault instead."},
            format="json",
            **admin_auth,
        )
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(changed.data["status"], "under_review")
        report = Report.objects.get(pk=report_id)
        self.assertIsNone(report.organization_id)
        self.assertEqual(report.work_orders.get().status, "cancelled")
        self.assertEqual(
            self.client.get("/api/staff/reports", **provider_auth).data["count"],
            0,
        )

    def test_organization_cannot_be_deactivated_while_reports_remain_open(self):
        created = self.submit()
        admin_auth = self.token_for(self.admin)
        self.client.post(f"/api/staff/reports/{created['reportId']}/actions", {"type": "start_review"}, format="json", **admin_auth)
        self.client.post(f"/api/staff/reports/{created['reportId']}/actions", {"type": "accept"}, format="json", **admin_auth)
        self.client.post(
            f"/api/staff/reports/{created['reportId']}/actions",
            {"type": "assign", "orgId": self.water.pk},
            format="json",
            **admin_auth,
        )
        blocked = self.client.patch(
            f"/api/admin/organizations/{self.water.pk}",
            {"isActive": False},
            format="json",
            **admin_auth,
        )
        self.assertEqual(blocked.status_code, 400)
        self.assertTrue(self.water.is_active)

        free_org = Organization.objects.create(name="Telecommunications Service")
        free_org.categories.add(self.categories[Category.TELECOM])
        deactivated = self.client.patch(
            f"/api/admin/organizations/{free_org.pk}",
            {"isActive": False},
            format="json",
            **admin_auth,
        )
        self.assertEqual(deactivated.status_code, 200, deactivated.data)
        self.assertFalse(deactivated.data["isActive"])

    def test_chat_answers_only_from_approved_platform_faqs_and_handles_unknowns(self):
        answer = self.client.post("/api/public/chat", {"message": "How do I submit a report?"}, format="json")
        self.assertEqual(answer.status_code, 200)
        self.assertEqual(answer.data["source"], "CivicShield User Guide")
        self.assertIn("No citizen account", answer.data["text"])
        unknown = self.client.post("/api/public/chat", {"message": "What is the unannounced water repair schedule?"}, format="json")
        self.assertNotIn("source", unknown.data)
        self.assertIn("verified information", unknown.data["text"])
