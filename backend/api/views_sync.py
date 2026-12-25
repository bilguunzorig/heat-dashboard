from rest_framework.decorators import api_view, permission_classes  # Function view decorators.
from rest_framework.permissions import IsAdminUser  # Staff only.
from rest_framework.response import Response  # Return JSON.

from .chirpstack import sync_from_chirpstack  # The sync routine.


@api_view(["POST"])  # Only POST.
@permission_classes([IsAdminUser])  # Staff only.
def sync_chirpstack(request):  # POST /api/sync/
    """Manually pull current events from ChirpStack into the dashboard database."""
    dev_eui = request.data.get("dev_eui")  # Optional: sync just one device.
    result = sync_from_chirpstack(dev_eui)  # Run the sync now.
    status = 200 if result["ok"] else 502  # 200 on success, 502 on failure.
    return Response(result, status=status)  # Return the summary.
