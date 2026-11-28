from django.contrib import admin
from django.urls import include, path

from accounts import admin_views as accounts_admin_views
from .views import health

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/auth/", include("accounts.urls")),
    path("api/staff/", include("audit.urls")),
    path("api/", include("scheduling.urls")),
    path("api/admin/staff/", accounts_admin_views.AdminStaffListView.as_view(), name="admin-staff-list"),
    path("api/admin/staff/<int:pk>/", accounts_admin_views.AdminStaffDetailView.as_view(), name="admin-staff-detail"),
]