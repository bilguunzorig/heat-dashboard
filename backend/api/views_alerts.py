from rest_framework.decorators import api_view, permission_classes  # Function views.
from rest_framework.permissions import IsAuthenticated  # Any logged-in user.
from rest_framework.response import Response  # Return JSON.

from .models import DismissedAlert  # Alerts the user hid.


def serialize(item):  # One hidden alert as JSON.
    return {
        "key": item.key,  # Stable alert id.
        "label": item.label,  # Human-readable text.
        "created_at": item.created_at,  # When it was hidden.
    }


@api_view(["GET", "POST"])  # GET = list, POST = hide one.
@permission_classes([IsAuthenticated])  # Must be logged in.
def dismissed_alerts(request):  # /api/alerts/dismissed/
    if request.method == "GET":  # List hidden alerts.
        return Response([serialize(x) for x in DismissedAlert.objects.filter(user=request.user)])  # Newest first.

    key = str(request.data.get("key") or "").strip()  # Alert id to hide.
    label = str(request.data.get("label") or "")[:300]  # Optional display text.
    if not key or len(key) > 200 or "/" in key or key in {".", ".."}:
        return Response({"detail": "Invalid alert key"}, status=400)

    item, created = DismissedAlert.objects.get_or_create(  # Hide it (idempotent).
        user=request.user, key=key, defaults={"label": label}
    )
    if label and item.label != label:  # Keep the label fresh.
        item.label = label
        item.save(update_fields=["label"])
    return Response(serialize(item), status=201 if created else 200)  # Return the row.


@api_view(["DELETE"])  # Only DELETE.
@permission_classes([IsAuthenticated])  # Must be logged in.
def dismissed_alert_detail(request, key):  # /api/alerts/dismissed/{key}/
    DismissedAlert.objects.filter(user=request.user, key=key).delete()  # Un-hide it.
    return Response(status=204)  # Done.
