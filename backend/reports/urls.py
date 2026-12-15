from django.urls import path

from .views import (
    PublicReportCreateView,
    PublicReportTrackView,
    StaffReportDetailView,
    StaffReportListView,
)


urlpatterns = [
    path(
        "public/reports",
        PublicReportCreateView.as_view(),
        name="public-report-create",
    ),
    path(
        "public/reports/track",
        PublicReportTrackView.as_view(),
        name="public-report-track",
    ),
    path(
        "staff/reports",
        StaffReportListView.as_view(),
        name="staff-report-list",
    ),
    path(
        "staff/reports/<str:report_id>",
        StaffReportDetailView.as_view(),
        name="staff-report-detail",
    ),
]