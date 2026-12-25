import re  # Regex: used to trim long fractional seconds (nanoseconds).
from datetime import datetime, timedelta, timezone as dt_timezone  # Date/time helpers; dt_timezone avoids clashing with Django's.

from django.utils.dateparse import parse_datetime  # Django helper: ISO string -> datetime.

from .models import Device, DeviceEvent, Reading, Uplink  # The four database tables we write to.

# The meter's own clock reports local Mongolian time (UTC+8).
LOCAL_TZ = dt_timezone(timedelta(hours=8))


def parse_time(value):  # Turn a ChirpStack time string into a Python datetime.
    """Convert a ChirpStack time string (may have nanoseconds) into a datetime."""
    if not value:  # Missing value?
        return None  # Nothing to parse.
    value = re.sub(r"(\.\d{6})\d+", r"\1", value)  # Keep 6 decimal places, drop extra nanoseconds.
    return parse_datetime(value)  # Parse the cleaned ISO-8601 string.


def parse_device_time(value):  # Turn the meter's own clock string into a datetime.
    try:  # The format may be missing or wrong.
        return datetime.strptime(value, "%Y-%m-%d %H:%M:%S").replace(tzinfo=LOCAL_TZ)  # "2026-12-07 13:05:07" as UTC+8.
    except (TypeError, ValueError):  # Not a string, or wrong shape.
        return None  # Treat as "no device time".


def detect_kind(e):  # Guess what type of ChirpStack event this is.
    if "fPort" in e and "fCnt" in e:  # Uplinks always carry a port + frame counter.
        return "up"  # Real meter reading.
    if "batteryLevel" in e or "margin" in e:  # Status messages carry battery/margin.
        return "status"  # Device status event.
    if "code" in e and "level" in e:  # Log messages carry a code + level.
        return "log"  # Device log event.
    return "unknown"  # Anything else.


def get_device(e, seen_at):  # Find or create the local Device row for this event.
    info = e.get("deviceInfo") or {}  # Device identity block from ChirpStack.
    rx = (e.get("rxInfo") or [{}])[0]  # First receiver (gateway) info.
    loc = rx.get("location") or {}  # Gateway GPS location, if present.
    obj = e.get("object") or {}  # Decoded meter payload.

    device, created = Device.objects.get_or_create(  # Look up by EUI, create on first sight.
        dev_eui=info["devEui"],  # Unique radio device id, e.g. 0000000000000001.
        defaults={  # Values used only when the row is created.
            "name": info.get("deviceName", ""),  # Device name from ChirpStack.
            "application": info.get("applicationName", ""),  # Application name.
            "tenant": info.get("tenantName", ""),  # Tenant name.
            "device_profile": info.get("deviceProfileName", ""),  # Device profile.
            "latitude": loc.get("latitude"),  # Last known latitude.
            "longitude": loc.get("longitude"),  # Last known longitude.
        },
    )
    changed = False  # Track whether we need to save.
    if obj.get("address") and device.meter_address != obj["address"]:  # Meter serial number from the payload.
        device.meter_address = obj["address"]  # Update it.
        changed = True  # Needs saving.
    if seen_at and (device.last_seen_at is None or seen_at > device.last_seen_at):  # Only move forward in time.
        device.last_seen_at = seen_at  # Remember the newest event time.
        changed = True  # Needs saving.
    if changed:  # Only write when something changed.
        device.save()  # Persist.
    return device  # Give the row back to the caller.


def handle_up(e, t):  # Store one uplink (a real meter reading).
    obj = e.get("object") or {}  # Decoded meter payload.
    device = get_device(e, t)  # Find/create the device and update last_seen.
    rx = (e.get("rxInfo") or [{}])[0]  # Receiver info (RSSI/SNR live here).

    # Some uplinks are MAC-level/empty (fPort 0, {"empty": true}) and carry no
    # meter values. Store the raw uplink, but never create a blank reading for
    # them -- otherwise "latest" becomes an all-null row and the UI shows dashes.
    values = {field: obj.get(key) for field, key in Reading.MEASUREMENTS.items()}
    state = obj.get("state") or {}
    alarms = {field: state.get(field, False) for field in Reading.ALARMS}
    has_data = any(value is not None for value in values.values()) or any(alarms.values())

    # ChirpStack replays the whole event history on every stream connect, so
    # the same uplink arrives again each sync. Store each event exactly once.
    _, up_created = Uplink.objects.get_or_create(  # Raw uplink row, deduplicated.
        device=device,  # Which device.
        received_at=t,  # Exact receive time.
        f_cnt=e["fCnt"],  # LoRaWAN frame counter (must be unique per send).
        defaults={  # Filled only on first insert.
            "f_port": e.get("fPort"),  # LoRaWAN port number.
            "rssi": rx.get("rssi"),  # Signal strength in dBm (e.g. -63).
            "snr": rx.get("snr"),  # Signal quality in dB (e.g. 13.8).
            "raw": e,  # Keep the full original JSON for debugging.
        },
    )

    if not has_data:  # Empty MAC uplink: no meter values to save.
        return "saved" if up_created else "duplicate"  # Count only the raw uplink.

    _, reading_created = Reading.objects.get_or_create(  # Clean reading row, also deduplicated.
        device=device,  # Which device.
        time=t,  # Same timestamp as the uplink.
        seq=obj.get("seq"),  # Meter's own message number (e.g. 118).
        defaults={  # Filled only on first insert.
            "device_time": parse_device_time(obj.get("device_time")),  # Meter's clock time.
            **values,
            **alarms,
        },
    )
    if not up_created and not reading_created:  # Both rows already existed.
        return "duplicate"  # Tell the caller nothing new was added.
    return "saved"  # Something new was stored.


def handle_other(e, kind, t):  # Store a status or log event.
    device = get_device(e, None)  # Find/create device; don't change last_seen here.
    _, created = DeviceEvent.objects.get_or_create(
        device=device, time=t, kind=kind, defaults={"payload": e},
    )
    return f"{kind}_saved" if created else "duplicate"


def process_event(e, kind=None):  # Route any ChirpStack event to the right handler.
    """Take any ChirpStack event and store it in the right place."""
    if not isinstance(e, dict):
        return "error"
    kind = kind or detect_kind(e)  # Use the given type, or guess it.
    if kind in ("up", "status", "log"):
        info = e.get("deviceInfo")
        if not isinstance(info, dict) or not isinstance(info.get("devEui"), str) or not info["devEui"].strip():
            return "error"
        try:
            timestamp = parse_time(e.get("time"))
        except (TypeError, ValueError, OverflowError):
            return "error"
        if timestamp is None or timestamp.tzinfo is None:
            return "error"
    if kind == "up":  # Real meter reading.
        return handle_up(e, timestamp) if e.get("fCnt") is not None else "error"
    if kind in ("status", "log"):  # Status or log event.
        return handle_other(e, kind, timestamp)  # Store as a DeviceEvent.
    return "ignored"  # Unknown event type: drop it.
