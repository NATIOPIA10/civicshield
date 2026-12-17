from django.conf import settings
from django.db import models


class Report(models.Model):

    class Category(models.TextChoices):
        ELECTRICITY = "electricity", "Electricity"
        WATER = "water", "Water Supply"
        TELECOM = "telecom", "Telecommunications"
        INFRASTRUCTURE = "infrastructure", "Construction and Infrastructure"

    class Status(models.TextChoices):
        SUBMITTED = "submitted", "Submitted"
        UNDER_REVIEW = "under_review", "Under Review"
        INCOMPLETE = "incomplete", "Incomplete"
        DUPLICATE = "duplicate", "Duplicate"
        ASSIGNED = "assigned", "Assigned"
        IN_PROGRESS = "in_progress", "In Progress"
        RESOLUTION_SUBMITTED = "resolution_submitted", "Resolution Submitted"
        RETURNED = "returned", "Returned"
        CLOSED = "closed", "Closed"

    id = models.CharField(max_length=30, primary_key=True)

    category = models.CharField(max_length=30, choices=Category.choices)
    original_category = models.CharField(max_length=30, choices=Category.choices)

    description = models.TextField(max_length=2000)
    area = models.CharField(max_length=200)

    latitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )
    longitude = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True
    )

    citizen_photo_path = models.CharField(
        max_length=500,
        null=True,
        blank=True,
    )

    tracking_code_hash = models.CharField(max_length=64, unique=True)
    hide_photo = models.BooleanField(default=True)
    hide_location = models.BooleanField(default=True)
    hide_description = models.BooleanField(default=True)
    hide_area = models.BooleanField(default=True)
    hide_evidence = models.BooleanField(default=True)

    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.SUBMITTED,
        db_index=True,
    )

    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="reports",
    )

    submitted_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_reports",
    )

    class Meta:
        ordering = ["-submitted_at"]
        indexes = [
            models.Index(fields=["category", "status"]),
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["submitted_at"]),
        ]

    def __str__(self):
        return f"{self.id} - {self.category} ({self.status})"
