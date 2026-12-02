from rest_framework import serializers
from .models import Organization


class OrganizationSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    workerCount = serializers.IntegerField(read_only=True, default=0)
    activeWorkerCount = serializers.IntegerField(read_only=True, default=0)
    inactiveWorkerCount = serializers.IntegerField(read_only=True, default=0)
    providerCount = serializers.IntegerField(read_only=True, default=0)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "category",
            "workerCount",
            "activeWorkerCount",
            "inactiveWorkerCount",
            "providerCount",
            "createdAt",
        ]

    def get_id(self, obj: Organization) -> str:
        return str(obj.pk)


class OrganizationCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)
    category = serializers.ChoiceField(choices=Organization.Category.choices)

    def validate_name(self, value: str) -> str:
        clean = value.strip()
        if not clean:
            raise serializers.ValidationError("Enter the organization's name.")
        if Organization.objects.filter(name__iexact=clean).exists():
            raise serializers.ValidationError("An organization with this name already exists.")
        return clean
