from datetime import timedelta
from django.test import override_settings
from django.utils import timezone
from django.core.cache import cache
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from common.models import AuditLog
from organizations.models import Organization
from workflow.models import Notification, WorkerTask
from .models import PasswordResetRequest, User


class Phase1AuthAndWorkerManagementTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.org_water = Organization.objects.create(
            name="Water Utility",
            category=Organization.Category.WATER,
        )
        self.org_electric = Organization.objects.create(
            name="Electric Utility",
            category=Organization.Category.ELECTRICITY,
        )

        self.admin = User.objects.create_user(
            username="admin_user",
            password="AdminPassword123!",
            email="admin@dilla.gov",
            name="City Admin",
            role=User.Role.ADMIN,
        )
        self.provider_water = User.objects.create_user(
            username="water_mgr",
            password="ProviderPassword123!",
            email="water@dilla.gov",
            name="Water Manager",
            role=User.Role.PROVIDER,
            organization=self.org_water,
        )
        self.provider_electric = User.objects.create_user(
            username="electric_mgr",
            password="ProviderPassword123!",
            email="electric@dilla.gov",
            name="Electric Manager",
            role=User.Role.PROVIDER,
            organization=self.org_electric,
        )
        self.worker_water = User.objects.create_user(
            username="worker_abebe",
            password="WorkerPassword123!",
            email="abebe@dilla.gov",
            name="Abebe Kebede",
            phone="+251911000111",
            position="Plumber",
            role=User.Role.WORKER,
            organization=self.org_water,
        )
        self.worker_electric = User.objects.create_user(
            username="worker_dawit",
            password="WorkerPassword123!",
            email="dawit@dilla.gov",
            name="Dawit Tesfaye",
            phone="+251911000222",
            position="Lineman",
            role=User.Role.WORKER,
            organization=self.org_electric,
            is_active=False,
        )

    def _auth(self, username: str, password: str):
        res = self.client.post(
            "/api/auth/login",
            {"usernameOrEmail": username, "password": password},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return res.data

    def test_authentication_for_admin_provider_and_worker_and_password_security(self):
        # Admin login by username
        admin_data = self._auth("admin_user", "AdminPassword123!")
        self.assertEqual(admin_data["user"]["role"], "admin")
        self.assertNotIn("password", admin_data["user"])
        self.assertNotIn("passwordHash", admin_data["user"])

        # Provider login by email (case-insensitive)
        provider_data = self._auth("WATER@DILLA.GOV", "ProviderPassword123!")
        self.assertEqual(provider_data["user"]["role"], "provider")
        self.assertEqual(provider_data["user"]["orgId"], str(self.org_water.pk))

        # Worker login
        worker_data = self._auth("worker_abebe", "WorkerPassword123!")
        self.assertEqual(worker_data["user"]["role"], "worker")
        self.assertNotIn("password", worker_data["user"])

        # Password stored as secure hash, never plaintext
        self.worker_water.refresh_from_db()
        self.assertNotEqual(self.worker_water.password, "WorkerPassword123!")
        self.assertTrue(self.worker_water.check_password("WorkerPassword123!"))

        # Inactive worker rejected on login
        self.client.credentials()
        inactive_res = self.client.post(
            "/api/auth/login",
            {"usernameOrEmail": "worker_dawit", "password": "WorkerPassword123!"},
            format="json",
        )
        self.assertEqual(inactive_res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn("deactivated", inactive_res.data["message"].lower())

        # Audit logs recorded
        self.assertTrue(AuditLog.objects.filter(action="login_success").count() >= 3)
        self.assertTrue(AuditLog.objects.filter(action="login_failed").exists())

    @override_settings(DEBUG=False)
    def test_refresh_cookie_is_secure_when_debug_is_disabled(self):
        response = self.client.post(
            "/api/auth/login",
            {"usernameOrEmail": "admin_user", "password": "AdminPassword123!"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        refresh_cookie = response.cookies["civicshield_refresh"]
        self.assertTrue(refresh_cookie["secure"])
        self.assertTrue(refresh_cookie["httponly"])
        self.assertEqual(refresh_cookie["samesite"], "Lax")

    def test_provider_worker_creation_and_username_uniqueness(self):
        self._auth("water_mgr", "ProviderPassword123!")

        # Missing required fields rejected
        bad = self.client.post(
            "/api/provider/workers",
            {"name": "", "username": "", "password": "short", "position": ""},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", bad.data["fields"])
        self.assertIn("username", bad.data["fields"])
        self.assertIn("password", bad.data["fields"])
        self.assertIn("position", bad.data["fields"])

        # Valid worker creation
        created = self.client.post(
            "/api/provider/workers",
            {
                "name": "Tigist Haile",
                "username": "tigist_w",
                "password": "TempPassword123!",
                "phone": "+251911999888",
                "email": "tigist@dilla.gov",
                "position": "Pipe Technician",
            },
            format="json",
        )
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created.data["orgId"], str(self.org_water.pk))
        self.assertEqual(created.data["role"], "worker")
        self.assertNotIn("password", created.data)

        # Case-insensitive duplicate username rejected
        dup = self.client.post(
            "/api/provider/workers",
            {
                "name": "Another Tigist",
                "username": "TIGIST_W",
                "password": "TempPassword123!",
                "position": "Inspector",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("already taken", dup.data["fields"]["username"].lower())

        # Audit log created
        self.assertTrue(AuditLog.objects.filter(action="worker_created", target_id=created.data["id"]).exists())

    def test_provider_organization_isolation(self):
        self._auth("water_mgr", "ProviderPassword123!")

        # Water provider only sees water workers, never electric workers
        res = self.client.get("/api/provider/workers")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        usernames = [w["username"] for w in res.data]
        self.assertIn("worker_abebe", usernames)
        self.assertNotIn("worker_dawit", usernames)

        # Water provider cannot view, edit, reset password, or assign tasks to electric worker
        detail = self.client.get(f"/api/provider/workers/{self.worker_electric.pk}")
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

        patch = self.client.patch(
            f"/api/provider/workers/{self.worker_electric.pk}",
            {"name": "Hacked"},
            format="json",
        )
        self.assertEqual(patch.status_code, status.HTTP_404_NOT_FOUND)

        reset = self.client.post(
            f"/api/provider/workers/{self.worker_electric.pk}/reset-password",
            {"newPassword": "NewPassword123!"},
            format="json",
        )
        self.assertEqual(reset.status_code, status.HTTP_404_NOT_FOUND)

        task_res = self.client.post(
            "/api/provider/tasks",
            {"title": "Cross org task", "assignedToId": str(self.worker_electric.pk)},
            format="json",
        )
        self.assertEqual(task_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_worker_counts_and_monitoring(self):
        # Create tasks for water worker (one completed, one pending overdue)
        now = timezone.now()
        WorkerTask.objects.create(
            title="Fix pipe",
            organization=self.org_water,
            assigned_to=self.worker_water,
            assigned_by=self.provider_water,
            status=WorkerTask.Status.COMPLETED,
            completed_at=now,
        )
        WorkerTask.objects.create(
            title="Check valve",
            organization=self.org_water,
            assigned_to=self.worker_water,
            assigned_by=self.provider_water,
            status=WorkerTask.Status.PENDING,
            due_date=now - timedelta(days=1),
        )

        self._auth("admin_user", "AdminPassword123!")
        summary = self.client.get("/api/admin/workers/summary")
        self.assertEqual(summary.status_code, status.HTTP_200_OK)
        self.assertEqual(summary.data["totalOrganizations"], 2)
        self.assertEqual(summary.data["totalWorkers"], 2)
        self.assertEqual(summary.data["activeWorkers"], 1)
        self.assertEqual(summary.data["inactiveWorkers"], 1)
        self.assertEqual(summary.data["workersWithAssignedTasks"], 1)
        self.assertEqual(summary.data["workersWithCompletedTasks"], 1)

        by_org = {p["organizationName"]: p for p in summary.data["providers"]}
        self.assertEqual(by_org["Water Utility"]["totalWorkers"], 1)
        self.assertEqual(by_org["Water Utility"]["activeWorkers"], 1)
        self.assertEqual(by_org["Water Utility"]["inactiveWorkers"], 0)
        self.assertEqual(by_org["Electric Utility"]["totalWorkers"], 1)
        self.assertEqual(by_org["Electric Utility"]["activeWorkers"], 0)
        self.assertEqual(by_org["Electric Utility"]["inactiveWorkers"], 1)

        # Open organization workers list with search & pagination
        org_workers = self.client.get(f"/api/admin/organizations/{self.org_water.pk}/workers?q=abebe&page=1&pageSize=5")
        self.assertEqual(org_workers.status_code, status.HTTP_200_OK)
        self.assertEqual(org_workers.data["count"], 1)
        self.assertEqual(org_workers.data["results"][0]["completedTasksCount"], 1)
        self.assertEqual(org_workers.data["results"][0]["overdueTasksCount"], 1)

    def test_unauthorized_access_attempts_and_worker_isolation(self):
        # Unauthenticated
        self.client.credentials()
        self.assertEqual(self.client.get("/api/admin/workers/summary").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/provider/workers").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/worker/dashboard").status_code, status.HTTP_401_UNAUTHORIZED)

        # Worker blocked from admin and provider endpoints
        self._auth("worker_abebe", "WorkerPassword123!")
        self.assertEqual(self.client.get("/api/admin/workers/summary").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/admin/organizations").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/provider/workers").status_code, status.HTTP_403_FORBIDDEN)

        # Worker cannot modify another worker's task
        other_task = WorkerTask.objects.create(
            title="Electric task",
            organization=self.org_electric,
            assigned_to=self.worker_electric,
            status=WorkerTask.Status.PENDING,
        )
        res = self.client.patch(
            f"/api/worker/tasks/{other_task.pk}",
            {"status": "completed"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

        # Provider blocked from admin and worker endpoints
        self._auth("water_mgr", "ProviderPassword123!")
        self.assertEqual(self.client.get("/api/admin/workers/summary").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/worker/dashboard").status_code, status.HTTP_403_FORBIDDEN)

    def test_logout_session_expiration_and_password_reset_flow(self):
        login_data = self._auth("worker_abebe", "WorkerPassword123!")
        refresh_tok = login_data["refresh"]

        # Logout blacklists refresh token
        logout_res = self.client.post("/api/auth/logout", {"refresh": refresh_tok}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertTrue(AuditLog.objects.filter(action="logout", actor=self.worker_water).exists())

        # Reusing blacklisted refresh token fails with 401
        refresh_res = self.client.post("/api/auth/refresh", {"refresh": refresh_tok}, format="json")
        self.assertEqual(refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Expired token fails with 401
        expired = RefreshToken.for_user(self.worker_water)
        expired_access = expired.access_token
        expired_access.set_exp(lifetime=-timedelta(minutes=5))
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {str(expired_access)}")
        self.assertEqual(self.client.get("/api/auth/me").status_code, status.HTTP_401_UNAUTHORIZED)

        # Forgot password + provider reset
        self.client.credentials()
        forgot = self.client.post(
            "/api/auth/forgot-password",
            {"identifier": "worker_abebe", "reason": "Locked out"},
            format="json",
        )
        self.assertEqual(forgot.status_code, status.HTTP_200_OK)
        self.assertTrue(PasswordResetRequest.objects.filter(user=self.worker_water, status="pending").exists())

        self._auth("water_mgr", "ProviderPassword123!")
        reset_res = self.client.post(
            f"/api/provider/workers/{self.worker_water.pk}/reset-password",
            {"newPassword": "ResetPassword99!"},
            format="json",
        )
        self.assertEqual(reset_res.status_code, status.HTTP_200_OK)
        self.assertTrue(
            PasswordResetRequest.objects.filter(user=self.worker_water, status="resolved").exists()
        )
        self.assertTrue(Notification.objects.filter(recipient=self.worker_water, kind="account_notice").exists())

        # Old password fails, new password succeeds
        self.client.credentials()
        old_try = self.client.post(
            "/api/auth/login",
            {"usernameOrEmail": "worker_abebe", "password": "WorkerPassword123!"},
            format="json",
        )
        self.assertEqual(old_try.status_code, status.HTTP_401_UNAUTHORIZED)
        new_try = self._auth("worker_abebe", "ResetPassword99!")
        self.assertTrue(new_try["user"]["mustChangePassword"])

    def test_worker_schedule_fields_are_persisted_with_role_isolation(self):
        self._auth("water_mgr", "ProviderPassword123!")
        updated = self.client.patch(
            f"/api/provider/workers/{self.worker_water.pk}",
            {
                "availability": User.Availability.IN_FIELD,
                "shift": "Day shift",
                "kebele": "Kebele 02",
            },
            format="json",
        )
        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data["availability"], User.Availability.IN_FIELD)
        self.assertEqual(updated.data["shift"], "Day shift")
        self.assertEqual(updated.data["kebele"], "Kebele 02")

        forbidden = self.client.patch(
            f"/api/provider/workers/{self.worker_electric.pk}",
            {"availability": User.Availability.OFF_DUTY},
            format="json",
        )
        self.assertEqual(forbidden.status_code, status.HTTP_404_NOT_FOUND)

        self._auth("worker_abebe", "WorkerPassword123!")
        own_profile = self.client.patch(
            "/api/worker/profile",
            {"availability": User.Availability.ON_BREAK},
            format="json",
        )
        self.assertEqual(own_profile.status_code, status.HTTP_200_OK)
        self.worker_water.refresh_from_db()
        self.assertEqual(self.worker_water.availability, User.Availability.ON_BREAK)
