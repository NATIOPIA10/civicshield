
from django.db.models import Count, Q
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsActiveStaff, IsAdminRole
from accounts.serializers import ApiErrorResponseSerializer
from common.audit import record_audit
from common.utils import validation_error
from .models import Organization
from .serializers import OrganizationCreateSerializer, OrganizationSerializer


def annotated_organizations():
    return Organization.objects.all().order_by("name").annotate(
        workerCount=Count("staff_users", filter=Q(staff_users__role=User.Role.WORKER), distinct=True),
        activeWorkerCount=Count(
            "staff_users",
            filter=Q(staff_users__role=User.Role.WORKER, staff_users__is_active=True),
            distinct=True,
        ),
        inactiveWorkerCount=Count(
            "staff_users",
            filter=Q(staff_users__role=User.Role.WORKER, staff_users__is_active=False),
            distinct=True,
        ),
        providerCount=Count(
            "staff_users",
            filter=Q(staff_users__role=User.Role.PROVIDER),
            distinct=True,
        ),
    )


class PublicStaffOrganizationListView(APIView):
    permission_classes = [IsActiveStaff]

    @extend_schema(
        responses={200: OrganizationSerializer(many=True)},
        description="List organizations for authenticated active staff.",
        tags=["organizations"],
    )
    def get(self, request):
        return Response(OrganizationSerializer(annotated_organizations(), many=True).data)

class AdminOrganizationsListCreateView(APIView):
    permission_classes = [IsAdminRole]

    @extend_schema(
        responses={200: OrganizationSerializer(many=True)},
        description="List all organizations with worker and provider counts.",
        tags=["admin - organizations"],
        operation_id="admin_organizations_list",
    )
    def get(self, request):
        return Response(OrganizationSerializer(annotated_organizations(), many=True).data)

    @extend_schema(
        request=OrganizationCreateSerializer,
        responses={
            201: OrganizationSerializer,
            400: ApiErrorResponseSerializer,
        },
        description="Create a new organization.",
        tags=["admin - organizations"],
        operation_id="admin_organizations_create",
    )
    def post(self, request):
        serializer = OrganizationCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return validation_error(serializer.errors)

        org = Organization.objects.create(
            name=serializer.validated_data["name"],
            category=serializer.validated_data["category"],
        )
        record_audit(
            request,
            "organization_created",
            organization=org,
            target_type="organization",
            target_id=org.pk,
            details={"name": org.name, "category": org.category},
        )
        created = annotated_organizations().get(pk=org.pk)
        return Response(OrganizationSerializer(created).data, status=status.HTTP_201_CREATED)
