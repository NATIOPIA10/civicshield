from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q
from rest_framework import serializers
from django.utils import timezone
from PIL import Image, UnidentifiedImageError
import warnings
from .models import Category, Organization, PublicAnnouncement, Report, ReportStatus, ServiceCategory, WorkOrder

User = get_user_model()


class OrganizationSerializer(serializers.ModelSerializer):
    categories = serializers.SlugRelatedField(many=True, slug_field="code", queryset=ServiceCategory.objects.all())
    isActive = serializers.BooleanField(source="is_active", required=False)

    class Meta:
        model = Organization
        fields = ("id", "name", "categories", "isActive")


class StaffUserSerializer(serializers.ModelSerializer):
    organization_id = serializers.IntegerField(source="organization.id", read_only=True, allow_null=True)

    class Meta:
        model = User
        fields = ("id", "username", "first_name", "last_name", "role", "organization_id", "is_active")


class CreateStaffUserSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=12)
    firstName = serializers.CharField(source="first_name", required=False, allow_blank=True, max_length=150)
    lastName = serializers.CharField(source="last_name", required=False, allow_blank=True, max_length=150)
    organizationId = serializers.PrimaryKeyRelatedField(
        source="organization", queryset=Organization.objects.filter(is_active=True), required=False, allow_null=True
    )

    class Meta:
        model = User
        fields = ("username", "password", "firstName", "lastName", "role", "organizationId")

    def validate(self, attrs):
        role = attrs.get("role")
        organization = attrs.get("organization")
        if role == User.Role.PROVIDER and not organization:
            raise serializers.ValidationError({"organizationId": "Provider accounts require an organization."})
        if role == User.Role.ADMIN and organization:
            raise serializers.ValidationError({"organizationId": "Administrator accounts cannot belong to a provider organization."})
        password = self.initial_data.get("password", "")
        try:
            validate_password(password, User(**attrs))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages})
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class ReportSubmissionSerializer(serializers.Serializer):
    title = serializers.CharField(min_length=5, max_length=120, trim_whitespace=True)
    category = serializers.ChoiceField(choices=Category.choices)
    description = serializers.CharField(min_length=20, max_length=2000, trim_whitespace=True)
    area = serializers.CharField(min_length=1, max_length=200, trim_whitespace=True)
    lat = serializers.DecimalField(source="latitude", max_digits=9, decimal_places=6, min_value=-90, max_value=90, required=False)
    lng = serializers.DecimalField(source="longitude", max_digits=10, decimal_places=6, min_value=-180, max_value=180, required=False)
    photo = serializers.FileField(required=False, allow_empty_file=False)

    def validate(self, attrs):
        if ("latitude" in attrs) != ("longitude" in attrs):
            raise serializers.ValidationError("Provide both latitude and longitude, or neither.")
        return attrs

    def validate_photo(self, file):
        if file.size > 5 * 1024 * 1024:
            raise serializers.ValidationError("Photo must be 5 MB or smaller.")
        try:
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                image = Image.open(file)
                if image.format not in {"JPEG", "PNG", "WEBP"}:
                    raise serializers.ValidationError("Only JPEG, PNG or WebP images are allowed.")
                if image.width * image.height > 25_000_000:
                    raise serializers.ValidationError("Image dimensions are too large.")
                image.verify()
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError, Image.DecompressionBombWarning):
            raise serializers.ValidationError("Only JPEG, PNG or WebP images are allowed.")
        file.seek(0)
        return file


class FeedbackSerializer(serializers.Serializer):
    reportId = serializers.CharField(max_length=24)
    trackingCode = serializers.CharField(max_length=16)
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(max_length=1000, required=False, allow_blank=True, trim_whitespace=True)


class PublicAnnouncementAdminSerializer(serializers.ModelSerializer):
    isPublished = serializers.BooleanField(source="is_published", required=False)
    publishedAt = serializers.DateTimeField(source="published_at", read_only=True)

    class Meta:
        model = PublicAnnouncement
        fields = ("id", "title", "body", "isPublished", "publishedAt")
        read_only_fields = ("id", "publishedAt")

    def validate_title(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter an announcement title.")
        return value.strip()

    def validate_body(self, value):
        if not value.strip():
            raise serializers.ValidationError("Enter announcement text.")
        return value.strip()


class WorkOrderSerializer(serializers.ModelSerializer):
    orgId = serializers.IntegerField(source="organization_id", read_only=True)
    assignedTo = serializers.IntegerField(source="assigned_to_id", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)
    deadlineAt = serializers.DateTimeField(source="deadline", read_only=True)

    class Meta:
        model = WorkOrder
        fields = ("id", "orgId", "assignedTo", "description", "priority", "deadlineAt", "status", "createdAt")


def report_payload(report, request=None):
    history = [
        {
            "status": event.new_status,
            "at": event.created_at.isoformat(),
            "reason": event.reason,
            "actor": (event.actor.get_full_name() or event.actor.username) if request and request.user.role == User.Role.ADMIN and event.actor_id else None,
            "previousStatus": event.previous_status or None,
        }
        for event in report.history.order_by("created_at", "id")
    ]
    note_queryset = report.notes.select_related("author").order_by("created_at")
    if request and request.user.role == User.Role.PROVIDER:
        note_queryset = note_queryset.filter(Q(author__role=User.Role.ADMIN) | Q(author__organization_id=request.user.organization_id))
    notes = [
        {"by": note.author.get_full_name() or note.author.username, "text": note.text, "at": note.created_at.isoformat()}
        for note in note_queryset
    ]
    citizen_replies = [
        {"message": reply.message, "at": reply.created_at.isoformat()}
        for reply in report.citizen_replies.order_by("created_at")
    ]
    work_orders = report.work_orders.all()
    if request and request.user.role == User.Role.PROVIDER:
        work_orders = work_orders.filter(organization_id=request.user.organization_id)
    latest_resolution = work_orders.filter(resolution__isnull=False).select_related("resolution").order_by("-resolution__submitted_at").first()
    resolution = None
    if latest_resolution:
        item = latest_resolution.resolution
        evidence = latest_resolution.evidence.order_by("-created_at").first()
        resolution = {
            "summary": item.summary,
            "evidenceName": evidence.file.name.rsplit("/", 1)[-1] if evidence else None,
            "evidenceUrl": evidence_url(evidence, request) if evidence else None,
            "at": item.submitted_at.isoformat(),
        }
    photo = report.citizen_photo
    return {
        "id": report.id,
        "title": report.title,
        "category": report.category,
        "originalCategory": report.original_category,
        "description": report.description,
        "area": report.area,
        "lat": float(report.latitude) if report.latitude is not None else None,
        "lng": float(report.longitude) if report.longitude is not None else None,
        "photoName": photo.name.rsplit("/", 1)[-1] if photo else None,
        "photoUrl": signed_file_url("citizen", report.id, request) if photo else None,
        "hidePhoto": report.hide_photo,
        "hideLocation": report.hide_location,
        "hideEvidence": not work_orders.filter(evidence__public=True).exists(),
        "status": report.status,
        "history": history,
        "orgId": report.organization_id,
        "organizationName": report.organization.name if report.organization_id else None,
        "notes": notes,
        "citizenReplies": citizen_replies,
        "resolution": resolution,
        "feedback": None if not hasattr(report, "feedback") else {
            "rating": report.feedback.rating,
            "comment": report.feedback.comment or None,
            "at": report.feedback.created_at.isoformat(),
        },
        "workOrders": [{
            **WorkOrderSerializer(work).data,
            "progress": [{
                "update": entry.update, "blocker": entry.blocker,
                "by": entry.actor.get_full_name() or entry.actor.username,
                "at": entry.created_at.isoformat(),
            } for entry in work.progress_entries.select_related("actor").order_by("created_at")],
            "evidence": [{
                "name": evidence.file.name.rsplit("/", 1)[-1],
                "url": evidence_url(evidence, request),
                "at": evidence.created_at.isoformat(),
            } for evidence in work.evidence.select_related("uploaded_by").order_by("created_at")],
        } for work in work_orders.select_related("organization", "assigned_to").prefetch_related("progress_entries__actor", "evidence")],
        "createdAt": report.created_at.isoformat(),
        "overdue": bool(
            report.status not in (ReportStatus.RESOLVED, ReportStatus.REJECTED, ReportStatus.DUPLICATE_LINKED, ReportStatus.WITHDRAWN)
            and report.deadline
            and report.deadline < timezone.now()
        ),
    }


def signed_file_url(kind, object_id, request):
    from django.core import signing
    from django.urls import reverse
    token = signing.dumps({"kind": kind, "id": str(object_id), "issued_for": "staff"}, salt="civicshield-file")
    path = reverse("file-download")
    if request is None:
        return f"{path}?token={token}"
    return request.build_absolute_uri(f"{path}?token={token}")


def evidence_url(evidence, request):
    return signed_file_url("evidence", evidence.pk, request)
