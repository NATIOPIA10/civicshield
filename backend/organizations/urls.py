from django.urls import path
from .views import AdminOrganizationsListCreateView, PublicStaffOrganizationListView

urlpatterns = [
    path("organizations", PublicStaffOrganizationListView.as_view(), name="organizations-list"),
    path("admin/organizations", AdminOrganizationsListCreateView.as_view(), name="admin-organizations"),
]
