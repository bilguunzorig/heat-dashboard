from django.contrib import admin
from django.urls import include, path
from rest_framework_simplejwt.views import TokenRefreshView

from api.views_auth import (
    CurrentUserView,
    EmailTokenObtainPairView,
    UserRegistrationView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/login/", EmailTokenObtainPairView.as_view()),
    path("api/auth/register/", UserRegistrationView.as_view(), name="user-register"),
    path("api/auth/me/", CurrentUserView.as_view(), name="current-user"),
    path("api/auth/refresh/", TokenRefreshView.as_view()),
    path("api/", include("api.urls")),
]