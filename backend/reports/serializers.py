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


class ReportTimelineItemSerializer(serializers.Serializer):
    label = serializers.CharField()
    at = serializers.DateTimeField()


class PublicReportTrackResponseSerializer(serializers.Serializer):
    id = serializers.CharField()
    category = serializers.CharField()
    description = serializers.CharField()
    area = serializers.CharField()
    submittedAt = serializers.DateTimeField()
    statusLabel = serializers.CharField()
    isResolved = serializers.BooleanField()
    timeline = ReportTimelineItemSerializer(many=True)
    resolution = serializers.CharField(
        allow_null=True,
        required=False,
    )
    categoryChanged = serializers.BooleanField()
    feedbackGiven = serializers.BooleanField()
