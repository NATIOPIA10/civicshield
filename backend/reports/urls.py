from django.urls import path

from .views import (
    PublicReportCreateView,
    PublicReportTrackView,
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
]