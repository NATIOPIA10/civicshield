from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):

    class Role(models.TextChoices):
        ADMIN = "admin", "Administrator"
        PROVIDER = "provider", "Service Provider"
        WORKER = "worker", "Worker"

    class Availability(models.TextChoices):
        ON_DUTY = "on_duty", "On duty"
        IN_FIELD = "in_field", "In field"
        ON_BREAK = "on_break", "On break"
        OFF_DUTY = "off_duty", "Off duty"
        ON_LEAVE = "on_leave", "On leave"

    name = models.CharField(max_length=150)

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.PROVIDER,
    )

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="staff_users",
    )

    phone = models.CharField(max_length=30, blank=True, default="")
    position = models.CharField(max_length=120, blank=True, default="")
    availability = models.CharField(
        max_length=20,
        choices=Availability.choices,
        default=Availability.ON_DUTY,
    )
    shift = models.CharField(max_length=120, blank=True, default="")
    kebele = models.CharField(max_length=120, blank=True, default="")
    must_change_password = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} ({self.role})"


class PasswordResetRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="password_reset_requests",
    )
    identifier = models.CharField(max_length=150)
    reason = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    resolved_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="resolved_password_resets",
    )
    resolved_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"Reset request for {self.identifier} ({self.status})"
