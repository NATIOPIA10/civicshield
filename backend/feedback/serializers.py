from rest_framework import serializers


class FeedbackCreateSerializer(serializers.Serializer):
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

    rating = serializers.IntegerField(
        min_value=1,
        max_value=5,
    )

    comment = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
