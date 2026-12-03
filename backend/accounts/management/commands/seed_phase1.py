from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone

from accounts.models import User
from organizations.models import Organization
from workflow.models import Notification, WorkerTask


class Command(BaseCommand):
    help = "Seed initial organizations, administrator, service providers, and sample workers/tasks."

    def handle(self, *args, **options):
        orgs_spec = [
            ("Electric utility (sample)", Organization.Category.ELECTRICITY, "provider_electric"),
            ("Water utility (sample)", Organization.Category.WATER, "provider_water"),
            ("Telecom provider (sample)", Organization.Category.TELECOM, "provider_telecom"),
            ("Roads and construction office (sample)", Organization.Category.INFRASTRUCTURE, "provider_roads"),
        ]

        orgs = {}
        for name, category, provider_username in orgs_spec:
            org, _ = Organization.objects.get_or_create(name=name, defaults={"category": category})
            orgs[category] = org
            if not User.objects.filter(username=provider_username).exists():
                User.objects.create_user(
                    username=provider_username,
                    password="provider12345",
                    name=name,
                    role=User.Role.PROVIDER,
                    organization=org,
                    position="Service Provider Manager",
                )

        if not User.objects.filter(username="admin").exists():
            User.objects.create_user(
                username="admin",
                password="admin12345",
                name="City administrator",
                email="admin@civicshield.local",
                role=User.Role.ADMIN,
                position="City Administrator",
                is_staff=True,
                is_superuser=True,
            )

        sample_workers = [
            ("worker_water_1", "Abebe Kebede", "water", "Field Plumber", "+251911223344", "abebe@civicshield.local"),
            ("worker_water_2", "Tigist Haile", "water", "Pipe Technician", "+251911223355", "tigist@civicshield.local"),
            ("worker_electric_1", "Dawit Tesfaye", "electricity", "Line Technician", "+251911334455", "dawit@civicshield.local"),
        ]
        now = timezone.now()
        for username, name, cat, position, phone, email in sample_workers:
            if not User.objects.filter(username=username).exists():
                worker = User.objects.create_user(
                    username=username,
                    password="worker12345",
                    name=name,
                    email=email,
                    phone=phone,
                    position=position,
                    role=User.Role.WORKER,
                    organization=orgs[cat],
                )
                if username == "worker_water_1":
                    t1 = WorkerTask.objects.create(
                        title="Inspect burst water main near market junction",
                        description="Shut off valve and replace damaged 4-inch joint.",
                        report_ref="CS-2026-0001",
                        organization=orgs[cat],
                        assigned_to=worker,
                        status=WorkerTask.Status.IN_PROGRESS,
                        priority=WorkerTask.Priority.HIGH,
                        due_date=now + timedelta(days=2),
                    )
                    WorkerTask.objects.create(
                        title="Check pressure regulator at Kebele 02",
                        description="Verify evening water pressure levels.",
                        organization=orgs[cat],
                        assigned_to=worker,
                        status=WorkerTask.Status.PENDING,
                        priority=WorkerTask.Priority.MEDIUM,
                        due_date=now - timedelta(days=1),
                    )
                    WorkerTask.objects.create(
                        title="Seal hydrant leak on University road",
                        description="Replaced gasket and verified zero leakage.",
                        organization=orgs[cat],
                        assigned_to=worker,
                        status=WorkerTask.Status.COMPLETED,
                        priority=WorkerTask.Priority.LOW,
                        completed_at=now - timedelta(days=2),
                        completion_notes="Gasket replaced and pressure tested.",
                    )
                    Notification.objects.create(
                        recipient=worker,
                        title=f"New task assigned: {t1.title}",
                        message="Assigned to you for CS-2026-0001.",
                        kind="task_assigned",
                        related_task=t1,
                    )

        self.stdout.write(self.style.SUCCESS("Phase 1 seed data ready."))
