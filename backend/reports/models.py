from django.contrib.auth.models import AbstractUser, UserManager as DjangoUserManager
from django.db import models
from django.utils import timezone


class Category(models.TextChoices):
    ELECTRICITY = "electricity", "Electricity"
    WATER = "water", "Water supply"
    TELECOM = "telecom", "Network and telecommunications"
    INFRASTRUCTURE = "infrastructure", "Construction and public infrastructure"


class ReportStatus(models.TextChoices):
    SUBMITTED = "submitted", "Submitted"
    UNDER_REVIEW = "under_review", "Under Review"
    NEEDS_CLARIFICATION = "needs_clarification", "Needs Clarification"
    ACCEPTED = "accepted", "Accepted"
    WORK_PLANNING = "work_planning", "Work Planning"
    IN_PROGRESS = "in_progress", "In Progress"
    PENDING_INSPECTION = "pending_inspection", "Pending Inspection"
    MORE_EVIDENCE_REQUIRED = "more_evidence_required", "More Evidence Required"
    RESOLVED = "resolved", "Resolved"
    REOPENED = "reopened", "Reopened"
    REJECTED = "rejected", "Rejected"
    DUPLICATE_LINKED = "duplicate_linked", "Duplicate Linked"
    WITHDRAWN = "withdrawn", "Withdrawn"


class WorkOrderStatus(models.TextChoices):
    PLANNED = "planned", "Planned"
    ACKNOWLEDGED = "acknowledged", "Acknowledged"
    IN_PROGRESS = "in_progress", "In Progress"
    BLOCKED = "blocked", "Blocked"
    SUBMITTED = "submitted", "Submitted for Review"
    RETURNED = "returned", "Returned for Correction"
    APPROVED = "approved", "Approved"
    CANCELLED = "cancelled", "Cancelled"


class CivicUserManager(DjangoUserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        extra_fields.setdefault("role", "admin")
        extra_fields.setdefault("organization", None)
        return super().create_superuser(username, email, password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = "admin", "City administrator"
        PROVIDER = "provider", "Service provider"

    role = models.CharField(max_length=16, choices=Role.choices, default=Role.PROVIDER)
    organization = models.ForeignKey("Organization", null=True, blank=True, on_delete=models.PROTECT, related_name="users")
    objects = CivicUserManager()

    def clean(self):
        super().clean()
        if self.role == self.Role.PROVIDER and not self.organization_id:
            from django.core.exceptions import ValidationError
            raise ValidationError({"organization": "Provider accounts must belong to an organization."})
        if self.role == self.Role.ADMIN and self.organization_id:
            from django.core.exceptions import ValidationError
            raise ValidationError({"organization": "Administrator accounts cannot be scoped to a provider organization."})


class Organization(models.Model):
    name = models.CharField(max_length=160, unique=True)
    categories = models.ManyToManyField("ServiceCategory", related_name="organizations")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class ServiceCategory(models.Model):
    code = models.CharField(max_length=32, choices=Category.choices, unique=True)
    name = models.CharField(max_length=120)
    is_active = models.BooleanField(default=True)

    def __str__(self):
        return self.name


class Report(models.Model):
    id = models.CharField(primary_key=True, max_length=24)
    title = models.CharField(max_length=120, default="Civic report")
    category = models.CharField(max_length=32, choices=Category.choices)
    original_category = models.CharField(max_length=32, choices=Category.choices)
    description = models.TextField(max_length=2000)
    area = models.CharField(max_length=200)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=10, decimal_places=6, null=True, blank=True)
    tracking_hash = models.CharField(max_length=64, unique=True)
    citizen_photo = models.FileField(upload_to="reports/citizen/%Y/%m/", null=True, blank=True)
    status = models.CharField(max_length=32, choices=ReportStatus.choices, default=ReportStatus.SUBMITTED, db_index=True)
    organization = models.ForeignKey(Organization, null=True, blank=True, on_delete=models.PROTECT, related_name="reports")
    duplicate_of = models.ForeignKey("self", null=True, blank=True, on_delete=models.PROTECT, related_name="duplicates")
    hide_photo = models.BooleanField(default=False)
    hide_location = models.BooleanField(default=False)
    deadline = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["category", "status"]), models.Index(fields=["organization", "status"])]


class WorkOrder(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="work_orders")
    organization = models.ForeignKey(Organization, on_delete=models.PROTECT, related_name="work_orders")
    assigned_to = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="work_orders")
    description = models.TextField(max_length=2000)
    priority = models.CharField(max_length=16, choices=[("low", "Low"), ("normal", "Normal"), ("high", "High"), ("urgent", "Urgent")], default="normal")
    deadline = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=24, choices=WorkOrderStatus.choices, default=WorkOrderStatus.PLANNED)
    created_by = models.ForeignKey(User, on_delete=models.PROTECT, related_name="created_work_orders")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class StatusHistory(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="history")
    previous_status = models.CharField(max_length=32, choices=ReportStatus.choices, blank=True)
    new_status = models.CharField(max_length=32, choices=ReportStatus.choices)
    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    reason = models.TextField(blank=True, max_length=1000)
    created_at = models.DateTimeField(default=timezone.now, db_index=True)


class WorkProgress(models.Model):
    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name="progress_entries")
    actor = models.ForeignKey(User, on_delete=models.PROTECT)
    update = models.TextField(max_length=2000)
    blocker = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Evidence(models.Model):
    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name="evidence")
    uploaded_by = models.ForeignKey(User, on_delete=models.PROTECT)
    file = models.FileField(upload_to="reports/evidence/%Y/%m/")
    public = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Resolution(models.Model):
    work_order = models.OneToOneField(WorkOrder, on_delete=models.CASCADE, related_name="resolution")
    summary = models.TextField(max_length=2000)
    submitted_by = models.ForeignKey(User, on_delete=models.PROTECT)
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_resolutions")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    decision_reason = models.TextField(blank=True, max_length=1000)


class Feedback(models.Model):
    report = models.OneToOneField(Report, on_delete=models.CASCADE, related_name="feedback")
    rating = models.PositiveSmallIntegerField()
    comment = models.CharField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Notification(models.Model):
    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    report = models.ForeignKey(Report, null=True, blank=True, on_delete=models.CASCADE)
    message = models.CharField(max_length=240)
    event = models.CharField(max_length=48)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class AuditLog(models.Model):
    actor = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL)
    report = models.ForeignKey(Report, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=64)
    details = models.JSONField(default=dict)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)


class InternalNote(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="notes")
    author = models.ForeignKey(User, on_delete=models.PROTECT)
    text = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)


class CitizenClarification(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name="citizen_replies")
    message = models.TextField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)


class KnowledgeSource(models.Model):
    question = models.CharField(max_length=300)
    answer = models.TextField(max_length=2000)
    keywords = models.JSONField(default=list)
    source_name = models.CharField(max_length=300)
    owner = models.CharField(max_length=160)
    approved = models.BooleanField(default=False)
    reviewed_at = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)


class PublicAnnouncement(models.Model):
    title = models.CharField(max_length=180)
    body = models.TextField(max_length=4000)
    is_published = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="announcements")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title
