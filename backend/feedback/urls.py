from django.urls import path

from .views import PublicFeedbackCreateView


urlpatterns = [
    path(
        "public/reports/feedback",
        PublicFeedbackCreateView.as_view(),
        name="public-report-feedback",
    ),
]