"""Small operational snapshot for the dashboard shell."""

from django.conf import settings  # Sync/offline settings.
from django.core.cache import cache  # Last sync result is cached here.
from rest_framework.permissions import IsAuthenticated  # Any logged-in user.
from rest_framework.response import Response  # Return JSON.
from rest_framework.views import APIView  # Class-based view.

from .models import Device, Reading  # Counts + newest reading time.


class SystemStatusView(APIView):  # GET /api/status/
    permission_classes = [IsAuthenticated]  # Must be logged in.

    def get(self, request):  # Build the status object.
        last = Reading.objects.order_by("-time").values_list("time", flat=True).first()  # Newest reading time.
        return Response(  # JSON body.
            {
                "devices": Device.objects.count(),  # Number of devices.
                "readings": Reading.objects.count(),  # Number of readings.
                "last_reading_at": last,  # Newest reading timestamp.
                "last_sync": cache.get("chirpstack_last_sync"),  # Result of the last pull.
                "sync_enabled": settings.CHIRPSTACK_SYNC_ENABLED,  # Is auto-pull on?
                "sync_interval": settings.CHIRPSTACK_SYNC_INTERVAL,  # Seconds between pulls (300).
                "offline_hours": settings.DEVICE_OFFLINE_HOURS,  # When a device counts as offline (36).
            }
        )
