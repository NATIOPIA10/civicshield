from django.contrib import admin
from django.urls import include, path
from rest_framework_simplejwt.views import TokenRefreshView
from reports.views import LoginView, MeView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/login", LoginView.as_view(), name="login"),
    path("api/auth/refresh", TokenRefreshView.as_view(), name="token-refresh"),
    path("api/auth/me", MeView.as_view(), name="me"),
    path("api/", include("reports.urls")),
]
