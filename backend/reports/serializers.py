from rest_framework import serializers

from .models import Report


class PublicReportCreateSerializer(serializers.ModelSerializer):
    lat = serializers.DecimalField(
        source="latitude",
        max_digits=9,
        decimal_places=6,
        min_value=-90,
        max_value=90,
        required=False,
        allow_null=True,
    )

    lng = serializers.DecimalField(
        source="longitude",
        max_digits=9,
        decimal_places=6,
        min_value=-180,
        max_value=180,
        required=False,
        allow_null=True,
    )

    photo = serializers.ImageField(
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Report
        fields = [
            "category",
            "description",
            "area",
            "lat",
            "lng",
            "photo",
        ]

    def validate_description(self, value):
        if len(value.strip()) < 20:
            raise serializers.ValidationError(
                "Description must contain at least 20 characters."
            )
        return value.strip()

    def validate_area(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError(
                "Area is required."
            )
        return value

    def validate(self, attrs):
        latitude = attrs.get("latitude")
        longitude = attrs.get("longitude")
        if (latitude is None) != (longitude is None):
            raise serializers.ValidationError(
                "Provide both latitude and longitude, or neither."
            )
        return attrs

    def validate_photo(self, value):
        if value and value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "Image must not exceed 5 MB."
            )
        return value

class TrackRequestSerializer(serializers.Serializer):
    reportId = serializers.CharField(
        max_length=30,
        trim_whitespace=True,
    )
    trackingCode = serializers.RegexField(
        regex=r"^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$",
        error_messages={
            "invalid": "Tracking code format must be XXXX-XXXX."
        },
    )
class PublicReportCreateResponseSerializer(serializers.Serializer):
    reportId = serializers.CharField()
    trackingCode = serializers.CharField()
    submittedAt = serializers.DateTimeField()


class ReportTimelineItemSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Report.Status.choices)
    label = serializers.CharField()
    at = serializers.DateTimeField()
    description = serializers.CharField()


class PublicReportTrackResponseSerializer(serializers.Serializer):
    id = serializers.CharField()
    category = serializers.CharField()
    status = serializers.ChoiceField(choices=Report.Status.choices)
    description = serializers.CharField()
    area = serializers.CharField()
    submittedAt = serializers.DateTimeField()
    lastUpdatedAt = serializers.DateTimeField()
    statusLabel = serializers.CharField()
    organizationName = serializers.CharField(allow_null=True)
    isResolved = serializers.BooleanField()
    timeline = ReportTimelineItemSerializer(many=True)
    resolution = serializers.CharField(
        allow_null=True,
        required=False,
    )
    resolutionDate = serializers.DateTimeField(allow_null=True)
    evidenceUrl = serializers.URLField(allow_null=True)
    categoryChanged = serializers.BooleanField()
    feedbackGiven = serializers.BooleanField()


class StaffReportHistorySerializer(serializers.Serializer):
    status = serializers.CharField()
    at = serializers.DateTimeField(source="created_at")


class StaffReportNoteSerializer(serializers.Serializer):
    by = serializers.SerializerMethodField()
    text = serializers.CharField()
    at = serializers.DateTimeField(source="created_at")

    def get_by(self, obj):
        return obj.author.name if obj.author else "Former staff member"


class StaffReportResolutionSerializer(serializers.Serializer):
    summary = serializers.CharField()
    evidenceName = serializers.SerializerMethodField()
    evidenceData = serializers.SerializerMethodField()
    at = serializers.DateTimeField(source="submitted_at")

    def get_evidenceName(self, obj):
        return obj.evidence_path.rsplit("/", 1)[-1] if obj.evidence_path else None

    def get_evidenceData(self, obj):
        if not obj.evidence_path:
            return None
        from common.storage import create_signed_url
        return create_signed_url(obj.evidence_path)


class StaffReportSerializer(serializers.ModelSerializer):
    originalCategory = serializers.CharField(source="original_category")
    lat = serializers.DecimalField(
        source="latitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    lng = serializers.DecimalField(
        source="longitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    photoName = serializers.SerializerMethodField()
    photoData = serializers.SerializerMethodField()
    hidePhoto = serializers.BooleanField(source="hide_photo")
    hideLocation = serializers.BooleanField(source="hide_location")
    hideDescription = serializers.BooleanField(source="hide_description")
    hideArea = serializers.BooleanField(source="hide_area")
    hideEvidence = serializers.BooleanField(source="hide_evidence")
    orgId = serializers.SerializerMethodField()
    history = StaffReportHistorySerializer(source="status_history", many=True)
    notes = StaffReportNoteSerializer(source="internal_notes", many=True)
    resolution = serializers.SerializerMethodField()
    feedback = serializers.SerializerMethodField()
    createdAt = serializers.DateTimeField(source="submitted_at")

    class Meta:
        model = Report
        fields = [
            "id",
            "category",
            "originalCategory",
            "description",
            "area",
            "lat",
            "lng",
            "photoName",
            "photoData",
            "hidePhoto",
            "hideLocation",
            "hideDescription",
            "hideArea",
            "hideEvidence",
            "status",
            "history",
            "orgId",
            "notes",
            "resolution",
            "feedback",
            "createdAt",
        ]

    def get_orgId(self, obj):
        return str(obj.organization_id) if obj.organization_id else None

    def get_photoName(self, obj):
        return obj.citizen_photo_path.rsplit("/", 1)[-1] if obj.citizen_photo_path else None

    def get_photoData(self, obj):
        if not obj.citizen_photo_path:
            return None
        from common.storage import create_signed_url
        return create_signed_url(obj.citizen_photo_path)

    def get_resolution(self, obj):
        resolution = obj.resolutions.filter(
            review_status="pending"
        ).order_by("-submitted_at").first()
        if resolution is None:
            resolution = obj.resolutions.filter(
                review_status="returned"
            ).order_by("-submitted_at").first()
        if resolution is None:
            resolution = obj.resolutions.filter(
                review_status="approved"
            ).order_by("-submitted_at").first()
        return StaffReportResolutionSerializer(resolution).data if resolution else None

    def get_feedback(self, obj):
        feedback = getattr(obj, "feedback", None)
        if feedback is None:
            return None
        return {
            "rating": feedback.rating,
            "comment": feedback.comment,
            "at": feedback.created_at,
        }


class StaffReportManagementSerializer(serializers.ModelSerializer):
    orgId = serializers.SerializerMethodField()
    organizationName = serializers.CharField(
        source="organization.name",
        allow_null=True,
        read_only=True,
    )
    lat = serializers.DecimalField(
        source="latitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    lng = serializers.DecimalField(
        source="longitude",
        max_digits=9,
        decimal_places=6,
        allow_null=True,
        read_only=True,
    )
    createdAt = serializers.DateTimeField(source="submitted_at")
    updatedAt = serializers.DateTimeField(source="updated_at")

    class Meta:
        model = Report
        fields = [
            "id",
            "category",
            "description",
            "area",
            "lat",
            "lng",
            "status",
            "orgId",
            "organizationName",
            "createdAt",
            "updatedAt",
        ]

    def get_orgId(self, obj):
        return str(obj.organization_id) if obj.organization_id else None


class StaffReportActionSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=[
        "start_review",
        "mark_incomplete",
        "mark_duplicate",
        "assign",
        "reassign",
        "start_work",
        "submit_resolution",
        "approve",
        "return",
        "set_visibility",
        "change_category",
        "note",
    ])
    orgId = serializers.CharField(required=False, allow_blank=True)
    reason = serializers.CharField(required=False, allow_blank=True)
    text = serializers.CharField(required=False, allow_blank=True)
    category = serializers.ChoiceField(
        choices=Report.Category.choices,
        required=False,
    )
    summary = serializers.CharField(required=False, allow_blank=True)
    evidenceName = serializers.CharField(required=False, allow_blank=True)
    evidenceData = serializers.CharField(required=False, allow_blank=True)
    hidePhoto = serializers.BooleanField(required=False)
    hideLocation = serializers.BooleanField(required=False)
    hideDescription = serializers.BooleanField(required=False)
    hideArea = serializers.BooleanField(required=False)
    hideEvidence = serializers.BooleanField(required=False)
