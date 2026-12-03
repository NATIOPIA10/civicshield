from django.conf import settings
from django.db import models

from reports.models import Report


class ReportStatusHistory(models.Model):
    report = models.ForeignKey(
        "reports.Report",
        on_delete=models.CASCADE,
        related_name="status_history",
    )
    status = models.CharField(max_length=30, choices=Report.Status.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="report_status_changes",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.report_id} - {self.status}"


class ReportNote(models.Model):
    report = models.ForeignKey(
        "reports.Report",
        on_delete=models.CASCADE,
        related_name="internal_notes",
    )
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="report_notes",
    )
    text = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"Note for {self.report_id}"


class AuditLog(models.Model):
    report = models.ForeignKey(
        "reports.Report",
        on_delete=models.CASCADE,
        related_name="audit_logs",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="report_audit_logs",
    )
    action = models.CharField(max_length=50)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["report", "created_at"]),
            models.Index(fields=["action"]),
        ]

    def __str__(self):
        return f"{self.report_id} - {self.action}"


class ReportResolution(models.Model):

    class ReviewStatus(models.TextChoices):
        PENDING = "pending", "Pending Review"
        APPROVED = "approved", "Approved"
        RETURNED = "returned", "Returned"

    report = models.ForeignKey(
        "reports.Report",
        on_delete=models.CASCADE,
        related_name="resolutions",
    )
    summary = models.TextField(max_length=2000)
    evidence_path = models.CharField(
        max_length=500,
        null=True,
        blank=True,
    )
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="submitted_resolutions",
    )
    submitted_at = models.DateTimeField(auto_now_add=True)

    review_status = models.CharField(
        max_length=20,
        choices=ReviewStatus.choices,
        default=ReviewStatus.PENDING,
        db_index=True,
    )
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_resolutions",
    )
    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
    )
    return_reason = models.TextField(
        max_length=1000,
        blank=True,
    )

    class Meta:
        ordering = ["-submitted_at"]
        indexes = [
            models.Index(fields=["report", "review_status"]),
        ]

    def __str__(self):
        return f"Resolution for {self.report_id} ({self.review_status})"
