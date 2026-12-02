from rest_framework import serializers
from .models import AuditLog


class AuditLogSerializer(serializers.ModelSerializer):
    id = serializers.SerializerMethodField()
    actorUsername = serializers.CharField(source="actor_username", read_only=True)
    actorRole = serializers.CharField(source="actor_role", read_only=True)
    orgId = serializers.SerializerMethodField()
    organizationName = serializers.SerializerMethodField()
    targetType = serializers.CharField(source="target_type", read_only=True)
    targetId = serializers.CharField(source="target_id", read_only=True)
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "action",
            "actorUsername",
            "actorRole",
            "orgId",
            "organizationName",
            "targetType",
            "targetId",
            "details",
            "createdAt",
        ]

    def get_id(self, obj: AuditLog) -> str:
        return str(obj.pk)

    def get_orgId(self, obj: AuditLog) -> str | None:
        return str(obj.organization_id) if obj.organization_id else None

    def get_organizationName(self, obj: AuditLog) -> str | None:
        return obj.organization.name if obj.organization_id and obj.organization else None
