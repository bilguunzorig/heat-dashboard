from django.urls import path  # URL pattern helper.
from rest_framework.routers import DefaultRouter  # Auto-builds /devices/ routes.

from .views import DeviceViewSet, active_gateways  # Device routes + active gateways.
from .views_alerts import dismissed_alert_detail, dismissed_alerts  # Hidden alert list.
from .views_gateways import gateway_overview  # Gateway list built from uplinks.
from .views_ingest import chirpstack_webhook, upload_json  # Webhook + file upload.
from .views_status import SystemStatusView  # /status/.
from .views_sync import sync_chirpstack  # Manual sync.
from .views_users import AdminUserDetailView, AdminUserListCreateView  # User management.

router = DefaultRouter()  # Router instance.
router.register("devices", DeviceViewSet, basename="device")  # /devices/ + /devices/{id}/readings/.

urlpatterns = router.urls + [  # Router routes + the rest.
    path("alerts/dismissed/", dismissed_alerts, name="dismissed-alerts"),  # List/hide alerts.
    path("alerts/dismissed/<str:key>/", dismissed_alert_detail, name="dismissed-alert-detail"),  # Restore one.
    path("gateways/", gateway_overview, name="gateway-overview"),  # Gateway list (from uplinks).
    path("gateways/active/", active_gateways, name="active-gateways"),  # Only active gateways.
    path("ingest/chirpstack/", chirpstack_webhook),  # Push events with a secret header.
    path("ingest/upload/", upload_json),  # Upload a JSON file.
    path("sync/", sync_chirpstack),  # Manually pull from ChirpStack.
    path("status/", SystemStatusView.as_view(), name="system-status"),  # System snapshot.
    path("users/", AdminUserListCreateView.as_view(), name="admin-user-list"),  # List/create users.
    path("users/<int:pk>/", AdminUserDetailView.as_view(), name="admin-user-detail"),  # Read/update one user.
]
