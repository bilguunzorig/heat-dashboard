from datetime import timedelta  # For the "offline" cutoff window.
from math import isfinite  # Reject NaN/Infinity from JSON.

from django.conf import settings  # DEVICE_OFFLINE_HOURS etc.
from django.core.cache import cache  # Cache the built history for 5 minutes.
from django.db.models import Count, Max  # Used to build a cache version key.
from django.utils import timezone  # Current time.
from rest_framework.decorators import api_view, permission_classes  # Function-based API view decorators.
from rest_framework.permissions import IsAdminUser  # Only staff may call this.
from rest_framework.response import Response  # Return JSON.
from rest_framework.serializers import IntegerField  # Validate the device_id query param.

from .models import Gateway, Uplink  # Source tables: gateway registry + raw uplinks.


def number(value):  # Convert to a finite float, or None.
    if isinstance(value, bool):  # True/False are not numbers here.
        return None  # Reject booleans.
    try:  # Try converting.
        value = float(value)  # Strings/ints -> float.
    except (ValueError, TypeError, OverflowError):  # Not numeric.
        return None  # Give up.
    return value if isfinite(value) else None  # Reject NaN/Infinity.


def coordinates(location):  # Extract a valid (lat, lng) pair.
    if not isinstance(location, dict):  # Must be an object.
        return None  # Nothing usable.
    lat = number(location.get("latitude"))  # Latitude.
    lng = number(location.get("longitude"))  # Longitude.
    if lat is None or lng is None or (lat == 0 and lng == 0):  # Missing or 0,0 "no fix".
        return None  # Treat as no location.
    if abs(lat) <= 90 and abs(lng) <= 180:  # Valid ranges?
        return lat, lng  # Return the pair.
    return None  # Out of range.


def gateway_history(meter_id=None):  # Build per-gateway stats from raw uplinks.
    # The receiver list can include several gateways for the same meter report.
    uplinks = Uplink.objects.all()  # All uplinks, or filtered below.
    cache_key = "gateway-history-v1"  # Base cache key.
    if meter_id is not None:  # Filter to one meter.
        uplinks = uplinks.filter(device_id=meter_id)  # Only that device.
        cache_key += f":device:{meter_id}"  # Separate cache entry.
    version = uplinks.aggregate(last=Max("pk"), total=Count("pk"))  # Cheap "has data changed?" fingerprint.
    cached = cache.get(cache_key)  # Look in cache.
    if cached and cached[0] == version:  # Same fingerprint?
        return cached[1]  # Reuse the built history.

    history = {}  # eui -> stats dict.
    rows = uplinks.order_by("-received_at", "-pk").values_list(  # Newest first.
        "received_at", "device_id", "raw__rxInfo", "raw__object"  # Only the fields we need.
    )
    for timestamp, device_id, receivers, report in rows.iterator(chunk_size=500):  # Stream rows to save memory.
        seen = set()  # Gateways already counted for this uplink.
        for rx in receivers or []:  # Each receiver that heard this uplink.
            if not isinstance(rx, dict):  # Skip malformed entries.
                continue  # Next receiver.
            eui = str(rx.get("gatewayId") or rx.get("gatewayEui") or "").strip().lower()  # Normalise gateway id.
            if not eui or eui in seen:  # Missing id or duplicate receiver.
                continue  # Skip.
            seen.add(eui)  # Mark as counted.
            if eui not in history:  # First time we see this gateway.
                history[eui] = {  # Create its stats.
                    "last_seen_at": timestamp, "location": None, "devices": set(),  # Newest time, GPS, meters heard.
                    "samples": [], "uplinks": 0,  # Recent samples, uplink count.
                }
            item = history[eui]  # Shorthand.
            item["devices"].add(device_id)  # Remember which meter it heard.
            item["uplinks"] += 1  # Count the uplink.
            if item["location"] is None:  # No GPS yet?
                item["location"] = coordinates(rx.get("location"))  # Use this receiver's GPS.
            if len(item["samples"]) < 48:  # Keep the newest 48 samples.
                data = report if isinstance(report, dict) else {}  # Decoded payload.
                item["samples"].append({  # Add one sample row.
                    "time": timestamp, "device_id": device_id,  # When + which meter.
                    "rssi": number(rx.get("rssi")), "snr": number(rx.get("snr")),  # Signal values.
                    "supply": number(data.get("supply_temp_c")),  # Supply temp at that time.
                    "return_temp": number(data.get("return_temp_c")),  # Return temp at that time.
                })
    cache.set(cache_key, (version, history), timeout=300)  # Cache for 5 minutes.
    return history  # eui -> stats.


@api_view(["GET"])  # Only GET is allowed.
@permission_classes([IsAdminUser])  # Staff only.
def gateway_overview(request):  # GET /api/gateways/
    meter_id = None  # Optional filter.
    if "device_id" in request.query_params:  # Filter by meter?
        meter_id = IntegerField(min_value=1, max_value=2**63 - 1).run_validation(  # Validate it.
            request.query_params["device_id"]  # The raw value.
        )
    history = gateway_history(meter_id)  # Build/read the stats.
    registry = {g.gateway_eui.strip().lower(): g for g in Gateway.objects.all()}  # Saved gateway rows by EUI.
    cutoff = timezone.now() - timedelta(hours=settings.DEVICE_OFFLINE_HOURS)  # "Active" if seen after this.
    results = []  # Output list.
    receivers = history.keys() if meter_id is not None else history.keys() | registry.keys()  # Union of seen + registered.
    for eui in sorted(receivers):  # Stable order.
        registered = registry.get(eui)  # Saved row, if any.
        item = history.get(eui, {})  # Stats, if seen.
        location = None  # Coordinates to return.
        last_seen = item.get("last_seen_at")  # Newest uplink time.
        if registered:  # Have a saved gateway row.
            location = coordinates({"latitude": registered.latitude, "longitude": registered.longitude})  # Use saved GPS.
            if meter_id is None and registered.last_seen_at and (not last_seen or registered.last_seen_at > last_seen):  # Saved time newer?
                last_seen = registered.last_seen_at  # Use it.
        location = location or item.get("location")  # Fall back to GPS from uplinks.
        if last_seen:  # Have a time?
            status = Gateway.Status.ACTIVE if last_seen >= cutoff else Gateway.Status.INACTIVE  # Active if recent.
        else:  # No time at all.
            status = registered.status  # Use the saved status.
        results.append({  # One gateway row.
            "gateway_eui": eui,  # Gateway id.
            "name": registered.name if registered else "",  # Saved name, if any.
            "latitude": location[0] if location else None,  # Latitude.
            "longitude": location[1] if location else None,  # Longitude.
            "last_seen_at": last_seen,  # Last heard.
            "status": status,  # active/inactive/unknown.
            "meter_count": len(item.get("devices", [])),  # How many meters it heard.
            "uplinks": item.get("uplinks", 0),  # How many uplinks it received.
            "samples": item.get("samples", []),  # Recent RSSI/SNR/temp samples.
        })
    return Response(results)  # JSON array.
