import hmac  # Constant-time secret comparison.
import json  # Parse uploaded JSON.
from collections import Counter  # Count saved/duplicate/error results.

from django.conf import settings  # INGEST_SECRET.
from rest_framework.decorators import (  # View decorators.
    api_view,
    authentication_classes,
    parser_classes,
    permission_classes,
)
from rest_framework.parsers import MultiPartParser  # Accept file uploads.
from rest_framework.permissions import IsAdminUser  # Staff-only upload.
from rest_framework.response import Response  # Return JSON.

from .ingest import process_event  # Store one event.


@api_view(["POST"])  # Only POST.
@authentication_classes([])  # No user login; a secret header is used instead.
@permission_classes([])  # No DRF permission (checked manually below).
def chirpstack_webhook(request):  # POST /api/ingest/chirpstack/?event=up
    secret = getattr(settings, "INGEST_SECRET", "")  # Expected shared secret.
    given = request.headers.get("X-Ingest-Secret", "")  # Secret sent by the caller.
    if not secret or not hmac.compare_digest(secret, given):  # Missing or wrong secret.
        return Response({"detail": "forbidden"}, status=403)  # 403.

    kind = request.query_params.get("event", "")  # Event type from the query string.
    if kind not in ("up", "status", "log"):  # Unknown type.
        return Response({"result": "ignored"})  # Do nothing.

    result = process_event(request.data, kind)  # Store it.
    return Response({"result": result})  # e.g. {"result": "saved"}.


@api_view(["POST"])  # Only POST.
@parser_classes([MultiPartParser])  # Accept multipart file upload.
@permission_classes([IsAdminUser])  # Staff only.
def upload_json(request):  # POST /api/ingest/upload/
    f = request.FILES.get("file")  # Uploaded file.
    if not f:  # No file sent.
        return Response({"detail": "Файл сонгоогүй байна"}, status=400)  # "No file selected."
    if f.size > 20 * 1024 * 1024:  # Larger than 20 MB.
        return Response({"detail": "Файл хэт том (20MB-аас бага байх ёстой)"}, status=400)  # "File too big."

    try:  # File must be UTF-8 text.
        text = f.read().decode("utf-8-sig").strip()  # Read + strip BOM/space.
    except UnicodeDecodeError:  # Not UTF-8.
        return Response({"detail": "Файлыг уншиж чадсангүй (UTF-8 биш байна)"}, status=400)  # "Can't read."

    try:  # Try a normal JSON file first.
        data = json.loads(text)  # Parse it.
        events = data if isinstance(data, list) else [data]  # Allow a single object or an array.
    except json.JSONDecodeError:  # Maybe it's JSON Lines (one object per line).
        events = []  # Collect line by line.
        for line in text.splitlines():  # Each line.
            if not line.strip():  # Skip blank lines.
                continue  # Next line.
            try:  # Line must be JSON.
                events.append(json.loads(line))  # Parse + add.
            except json.JSONDecodeError:  # Bad line.
                return Response({"detail": "Энэ нь зөв JSON файл биш байна"}, status=400)  # "Not valid JSON."

    counts = Counter()  # Result counters.
    for e in events:  # Each event.
        if not isinstance(e, dict) or "deviceInfo" not in e:  # Must look like a ChirpStack event.
            counts["error"] += 1  # Count the bad row.
            continue  # Skip it.
        try:  # Ingest may fail per event.
            counts[process_event(e)] += 1  # Store + count.
        except Exception:  # Unexpected failure.
            counts["error"] += 1  # Count it.

    return Response({"total": len(events), "counts": dict(counts)})  # Summary.
