from django.db.models import OuterRef, Prefetch, Subquery
from rest_framework import serializers
from rest_framework import viewsets  # Read-only viewset base class.
from rest_framework.decorators import action, api_view, permission_classes  # Extra route + function views.
from rest_framework.permissions import IsAdminUser  # Staff-only endpoints.
from rest_framework.response import Response  # Return JSON.

from .models import Device, Gateway, Reading, Uplink  # Tables we read.
from .serializers import DeviceSerializer, ReadingSerializer  # JSON shapes.


@api_view(["GET"])  # Only GET.
@permission_classes([IsAdminUser])  # Staff only.
def active_gateways(request):  # GET /api/gateways/active/
    gateways = Gateway.objects.filter(status=Gateway.Status.ACTIVE).values(  # Only "active" gateways.
        "id", "name", "gateway_eui", "latitude", "longitude", "last_seen_at"  # Return these columns.
    )
    return Response(list(gateways))  # JSON array.


class DeviceViewSet(viewsets.ReadOnlyModelViewSet):  # /api/devices/ (list + detail, read-only).
    queryset = Device.objects.all().order_by("name", "dev_eui")  # Default ordering.
    serializer_class = DeviceSerializer  # Shape of each device.

    def get_queryset(self):
        devices = super().get_queryset()
        if self.action == "readings":
            return devices
        signal = Uplink.objects.filter(device_id=OuterRef("device_id"), received_at=OuterRef("time")).order_by("-pk")
        recent = Reading.objects.exclude(
            **{f"{field}__isnull": True for field in Reading.MEASUREMENTS},
            **{field: False for field in Reading.ALARMS},
        ).annotate(
            rssi=Subquery(signal.values("rssi")[:1]),
            snr=Subquery(signal.values("snr")[:1]),
        ).order_by("-time", "-pk")[:5]
        return devices.prefetch_related(Prefetch("readings", queryset=recent, to_attr="recent"))

    @action(detail=True, methods=["get"])  # Extra route: /api/devices/{id}/readings/
    def readings(self, request, pk=None):  # Return one device's history.
        device = self.get_object()  # Fetch the device by id (404 if missing).
        qs = device.readings.order_by("-time", "-pk")
        field = serializers.DateTimeField()
        start = field.run_validation(request.query_params["from"]) if "from" in request.query_params else None
        end = field.run_validation(request.query_params["to"]) if "to" in request.query_params else None
        if start and end and start > end:
            raise serializers.ValidationError({"to": "End must be at or after start."})
        if start:
            qs = qs.filter(time__gte=start)
        if end:
            qs = qs.filter(time__lte=end)
        # Limit the newest window, then return chronological data for charts.
        readings = list(qs[:5000])
        readings.reverse()
        uplinks = {  # Map timestamp -> uplink (for RSSI/SNR).
            u.received_at: u  # Key = time.
            for u in device.uplinks.filter(received_at__in=[r.time for r in readings]).only("received_at", "rssi", "snr").order_by("pk")  # Only matching uplinks.
        }
        data = ReadingSerializer(readings, many=True, context={"uplinks": uplinks}).data  # Serialize the list.
        return Response(data)  # JSON array.
