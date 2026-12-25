"""Pull device events from ChirpStack into the local heat-meter database."""

import json  # Parse the JSON body of each streamed event.
import logging  # Write sync results/errors to the server log.
import os  # Read the RUN_MAIN environment variable.
import sys  # Read command-line args (detect --noreload).
import threading  # Run the poller in a background thread.
import time  # Sleep between polls; stamp the last-sync time.
from collections import Counter  # Count how many events were saved/duplicated.
from concurrent.futures import ThreadPoolExecutor, as_completed  # Sync several devices in parallel.
from datetime import timezone as dt_timezone  # Aware UTC datetimes.

from django.conf import settings  # Read CHIRPSTACK_* values from .env.
from django.core.cache import cache  # Remember the last sync result for the API.
from django.db import close_old_connections  # Avoid stale DB connections in threads.

from .ingest import process_event  # The function that stores one parsed event.
from .models import Device  # The local device table.

logger = logging.getLogger(__name__)  # Module logger.

_sync_lock = threading.Lock()  # Only one sync at a time.
_poller_started = False  # Guard so the background loop starts only once.


def _grpc_modules():  # Import the gRPC packages lazily.
    try:  # Packages may not be installed.
        import grpc  # gRPC runtime.
        from chirpstack_api.api import (  # Generated ChirpStack protobuf modules.
            device_pb2,  # Device messages.
            device_pb2_grpc,  # Device gRPC stubs.
            internal_pb2,  # Internal messages (login, event stream).
            internal_pb2_grpc,  # Internal gRPC stubs.
        )
    except ImportError as exc:  # Missing dependency.
        raise RuntimeError(  # Give a clear fix.
            "ChirpStack gRPC packages are not installed. Run "
            "'pip install -r requirements.txt' in the backend virtual environment."
        ) from exc
    return grpc, device_pb2, device_pb2_grpc, internal_pb2, internal_pb2_grpc  # Hand the modules back.


def _timestamp(value):  # Convert a protobuf Timestamp to a Python datetime.
    """Convert a protobuf Timestamp to an aware UTC datetime, if present."""
    try:  # The field may be empty or invalid.
        return value.ToDatetime().replace(tzinfo=dt_timezone.utc)  # Naive -> aware UTC.
    except (AttributeError, ValueError, OverflowError):  # Missing/zero/out-of-range.
        return None  # Treat as "no value".


def _discover_devices(channel, metadata, device_pb2, device_pb2_grpc):  # List devices in the app (read-only).
    """List devices in the configured application without changing anything."""
    if not settings.CHIRPSTACK_APPLICATION_ID:  # No application configured.
        return []  # Nothing to discover.
    stub = device_pb2_grpc.DeviceServiceStub(channel)  # gRPC client for devices.
    found = []  # Collect results.
    offset = 0  # Pagination cursor.
    while True:  # Page through the list.
        response = stub.List(  # Call ListDevices.
            device_pb2.ListDevicesRequest(  # Request payload.
                application_id=settings.CHIRPSTACK_APPLICATION_ID,  # Which application.
                limit=200,  # Page size.
                offset=offset,  # Where to start.
            ),
            metadata=metadata,  # Auth token.
            timeout=10,  # Seconds.
        )
        for item in response.result:  # Each device in this page.
            if not item.dev_eui:  # Skip broken rows.
                continue  # Next device.
            last_seen = _timestamp(item.last_seen_at) if item.HasField("last_seen_at") else None  # Optional last-seen.
            found.append(  # Add a plain dict.
                {
                    "dev_eui": item.dev_eui,  # Device EUI.
                    "name": item.name or "",  # Device name.
                    "application": settings.CHIRPSTACK_APPLICATION_ID,  # Application id.
                    "device_profile": item.device_profile_name or "",  # Profile name.
                    "last_seen_at": last_seen,  # Last seen datetime.
                }
            )
        offset += len(response.result)  # Advance the cursor.
        if not response.result or offset >= response.total_count:  # No more pages.
            break  # Stop.
    return found  # All discovered devices.


def _register_devices(found):  # Save discovered devices locally.
    """Create local registry rows for discovered devices; never overwrite local edits."""
    added = 0  # How many new devices we created.
    for item in found:  # Each discovered device.
        device, created = Device.objects.get_or_create(dev_eui=item["dev_eui"])  # Find or create.
        changed = []  # Fields we changed.
        if created:  # Brand new row.
            added += 1  # Count it.
        for field in ("name", "application", "device_profile"):  # Text fields to fill.
            value = item.get(field)  # Incoming value.
            if value and not getattr(device, field):  # Only fill if empty.
                setattr(device, field, value)  # Set it.
                changed.append(field)  # Remember it changed.
        seen = item.get("last_seen_at")  # Incoming last-seen.
        if seen and (not device.last_seen_at or seen > device.last_seen_at):  # Only move forward.
            device.last_seen_at = seen  # Update.
            changed.append("last_seen_at")  # Remember.
        if changed:  # Anything to save?
            device.save(update_fields=changed)  # Save only those fields.
    return added  # Report how many were new.


def _stream_device(eui, internal, internal_pb2, metadata, grpc):  # Read one device's event stream.
    """Read one device's event stream and ingest new events."""
    close_old_connections()  # Fresh DB connection in this thread.
    counts = Counter()  # saved / duplicate / error counters.
    processed = 0  # How many events we looked at.
    try:  # Always clean up connections afterwards.
        request = internal_pb2.StreamDeviceEventsRequest(dev_eui=eui)  # Stream request for one device.
        try:  # The stream may end with a deadline.
            items = internal.StreamDeviceEvents(  # Open the stream.
                request,  # Which device.
                metadata=metadata,  # Auth token.
                timeout=settings.CHIRPSTACK_STREAM_TIMEOUT,  # How long to listen.
            )
            for item in items:  # Each streamed event.
                if not item.body:  # Empty frame.
                    continue  # Skip it.
                try:  # Body should be JSON.
                    event = json.loads(item.body)  # Parse it.
                except json.JSONDecodeError:  # Broken JSON.
                    counts["error"] += 1  # Count the error.
                    continue  # Skip it.
                if not isinstance(event, dict):  # Must be a JSON object.
                    counts["error"] += 1  # Count the error.
                    continue  # Skip it.
                try:
                    outcome = process_event(event)
                except (KeyError, ValueError, TypeError, AttributeError, OverflowError, IndexError):
                    # An invalid payload must not prevent later reports from being ingested.
                    counts["error"] += 1
                    continue
                counts[outcome] += 1
                processed += 1  # Count it as processed.
        except grpc.RpcError as exc:  # gRPC stream error.
            # ChirpStack keeps the stream open. A deadline just means we have
            # received everything currently available, not that sync failed.
            if exc.code() != grpc.StatusCode.DEADLINE_EXCEEDED:  # A real error?
                raise  # Rethrow so the caller logs it.
    finally:  # Always runs.
        close_old_connections()  # Don't leak connections.
    return counts, processed  # Per-device results.


def sync_from_chirpstack(dev_euis=None):  # Main entry: pull events into the DB.
    """Sync events for one device, a list of devices, or all configured devices."""
    with _sync_lock:  # One sync at a time.
        channel = None  # gRPC channel handle.
        try:  # Many things can fail; return a result instead of crashing.
            (
                grpc,  # Modules unpacked.
                device_pb2,
                device_pb2_grpc,
                internal_pb2,
                internal_pb2_grpc,
            ) = _grpc_modules()
            # End module unpacking.

            if not settings.CHIRPSTACK_USERNAME or not settings.CHIRPSTACK_PASSWORD:  # Need credentials.
                raise RuntimeError("ChirpStack credentials are not configured.")  # Clear error.

            if settings.CHIRPSTACK_GRPC_TLS:
                channel = grpc.secure_channel(settings.CHIRPSTACK_GRPC_SERVER, grpc.ssl_channel_credentials())
            else:
                channel = grpc.insecure_channel(settings.CHIRPSTACK_GRPC_SERVER)
            internal = internal_pb2_grpc.InternalServiceStub(channel)  # Internal service client.
            login = internal.Login(  # Log in with email/password.
                internal_pb2.LoginRequest(  # Login payload.
                    email=settings.CHIRPSTACK_USERNAME,  # Email.
                    password=settings.CHIRPSTACK_PASSWORD,  # Password.
                ),
                timeout=10,  # Seconds.
            )
            if not login.jwt:  # No token returned.
                raise RuntimeError("ChirpStack login returned an empty token.")  # Fail clearly.

            metadata = [("authorization", "Bearer " + login.jwt)]  # Auth header for every call.

            configured = (  # Which device EUIs to sync.
                settings.CHIRPSTACK_DEVICE_EUIS  # The .env list, by default.
                if dev_euis is None  # No explicit argument?
                else ([dev_euis] if isinstance(dev_euis, str) else list(dev_euis))  # Wrap a single string or copy a list.
            )
            configured = [eui.strip() for eui in configured if eui and eui.strip()]  # Clean whitespace/empties.

            discovered = []  # Devices found in ChirpStack.
            added = 0  # How many were new locally.
            if dev_euis is None and settings.CHIRPSTACK_DISCOVER_DEVICES:  # Auto-discovery enabled?
                close_old_connections()  # Fresh DB connection.
                discovered = _discover_devices(  # List the application's devices.
                    channel, metadata, device_pb2, device_pb2_grpc
                )
                added = _register_devices(discovered)  # Save new ones locally.

            euis = list(dict.fromkeys(configured))  # Start from the configured list.
            for item in discovered:  # Add discovered devices too.
                if item["dev_eui"] not in euis:  # Avoid duplicates.
                    euis.append(item["dev_eui"])  # Append.

            if not euis:  # Nothing to sync.
                raise RuntimeError(  # Tell the user how to fix it.
                    "No ChirpStack devices configured. Set CHIRPSTACK_DEVICE_EUIS "
                    "or CHIRPSTACK_APPLICATION_ID."
                )

            close_old_connections()  # Fresh connection before threads.
            counts = Counter()  # Total counters.
            processed = 0  # Total events processed.
            with ThreadPoolExecutor(  # Sync devices in parallel.
                max_workers=settings.CHIRPSTACK_SYNC_WORKERS  # Thread count from .env.
            ) as pool:  # Thread pool context.
                futures = {  # Start one task per device.
                    pool.submit(  # Submit the streaming task.
                        _stream_device, eui, internal, internal_pb2, metadata, grpc  # Arguments.
                    ): eui  # Remember which device each future belongs to.
                    for eui in euis  # For every device.
                }
                for future in as_completed(futures):  # As each device finishes.
                    eui = futures[future]  # Which device.
                    try:  # A device may fail on its own.
                        device_counts, device_processed = future.result()  # Collect its result.
                    except Exception:  # That device failed.
                        logger.exception("Could not sync device %s", eui)  # Log the traceback.
                        counts["device_error"] += 1  # Count it.
                        continue  # Keep going with other devices.
                    counts.update(device_counts)  # Merge the counts.
                    processed += device_processed  # Add the totals.

            failed = counts["device_error"]
            result = {
                "ok": failed < len(euis),
                "partial": failed < len(euis) and bool(failed or counts["error"]),
                **({"error": "No device streams completed."} if failed == len(euis) else {}),
                "devices": len(euis),  # How many devices synced.
                "registered": added,  # How many were newly registered.
                "processed": processed,  # Total events seen.
                "counts": dict(counts),  # saved / duplicate / error breakdown.
            }
            cache.set("chirpstack_last_sync", {**result, "at": time.time()}, None)  # Store for /status.
            return result  # Hand it back.
        except Exception:
            logger.exception("ChirpStack sync failed")  # Log the traceback.
            result = {  # Failure summary.
                "ok": False,  # Failure flag.
                "devices": 0,  # Nothing synced.
                "processed": 0,  # No events.
                "counts": {},  # No counts.
                "error": "Telemetry sync failed.",
            }
            cache.set("chirpstack_last_sync", {**result, "at": time.time()}, None)  # Store for /status.
            return result  # Hand it back.
        finally:  # Always clean up.
            if channel is not None:  # Channel was opened.
                channel.close()  # Close it.
            close_old_connections()  # Release DB connection.


def _poll_forever():  # Background loop: sync, sleep, repeat.
    while True:  # Never ends (daemon thread).
        result = sync_from_chirpstack()  # Run one sync.
        if result["ok"]:  # Success?
            logger.info(  # Log the summary.
                "ChirpStack sync: %s events from %s device(s)",
                result["processed"],  # Events seen.
                result["devices"],  # Devices synced.
            )
        else:  # Failure.
            logger.warning("ChirpStack sync failed: %s", result.get("error", "unknown error"))  # Log the reason.
        time.sleep(settings.CHIRPSTACK_SYNC_INTERVAL)  # Wait (300 s = 5 minutes).


def _start_poller():  # Start the loop exactly once.
    global _poller_started  # Need to update the module flag.
    if _poller_started or not settings.CHIRPSTACK_SYNC_ENABLED:  # Already running or disabled.
        return  # Do nothing.
    # runserver spawns a reloader child with RUN_MAIN=true. Only start there.
    if os.environ.get("RUN_MAIN") != "true" and "--noreload" not in sys.argv:  # Avoid two pollers.
        return  # Wrong process; skip.
    _poller_started = True  # Mark as started.
    threading.Thread(  # Create the background thread.
        target=_poll_forever,  # Function to run.
        name="chirpstack-sync",  # Thread name (for logs).
        daemon=True,  # Dies with the server.
    ).start()  # Start it.


def start_background_sync():  # Called from AppConfig.ready().
    """Called from AppConfig.ready(). Safe to call more than once."""
    try:  # Never let startup fail because of the poller.
        _start_poller()  # Try to start it.
    except Exception:  # Something went wrong.
        logger.exception("Could not start the ChirpStack sync poller")  # Log it.
