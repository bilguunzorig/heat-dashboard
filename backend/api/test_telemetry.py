from datetime import timedelta
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .chirpstack import sync_from_chirpstack
from .ingest import process_event
from .models import Device, DeviceEvent, Reading, Uplink


class TelemetryTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.viewer = get_user_model().objects.create_user(username="one")
        self.client.force_authenticate(self.viewer)
        self.meter = Device.objects.create(dev_eui="meter")
        self.url = f"/api/devices/{self.meter.pk}/readings/"
        self.time = timezone.now()
        self.frame = {
            "deviceInfo": {"devEui": "meter"}, "time": self.time.isoformat(),
            "fPort": 1, "fCnt": 1, "object": {"supply_temp_c": 0, "return_temp_c": 10},
            "rxInfo": [{"rssi": -70, "snr": 12}],
        }

    def test_latest_signal_and_empty_replays(self):
        self.assertEqual(process_event(self.frame), "saved")
        self.assertEqual(process_event(self.frame), "duplicate")
        for i, obj in enumerate([{"empty": True}, {"seq": 7}], start=2):
            event = {**self.frame, "time": (self.time + timedelta(minutes=i)).isoformat(),
                     "fCnt": i, "object": obj}
            self.assertEqual(process_event(event), "saved")
            self.assertEqual(process_event(event), "duplicate")
        self.assertEqual(Reading.objects.count(), 1)
        self.assertEqual(Uplink.objects.count(), 3)
        Reading.objects.create(device=self.meter, time=self.time + timedelta(hours=1), seq=8)
        latest = self.client.get("/api/devices/").json()[0]["latest"]
        self.assertEqual((latest["supply_temp_c"], latest["rssi"], latest["snr"]), (0, -70, 12))

    def test_five_complete_samples_and_constant_query_count(self):
        for i in range(12):
            d = Device.objects.create(dev_eui=f"x{i}")
            Reading.objects.bulk_create([
                Reading(device=d, time=self.time + timedelta(minutes=j),
                        supply_temp_c=10, return_temp_c=0 if i else None) for j in range(5)
            ])
        with self.assertNumQueries(2):
            rows = self.client.get("/api/devices/").json()
        self.assertEqual(sum(row["temperatures_stuck"] for row in rows), 11)

    def test_latest_window_chronological_and_filtered(self):
        Reading.objects.bulk_create([
            Reading(device=self.meter, time=self.time + timedelta(minutes=j), seq=j, power_kw=0)
            for j in range(5001)
        ])
        rows = self.client.get(self.url).json()
        self.assertEqual((len(rows), rows[0]["seq"], rows[-1]["seq"]), (5000, 1, 5000))
        filtered = self.client.get(self.url, {"to": self.time.isoformat()}).json()
        self.assertEqual([r["seq"] for r in filtered], [0])
        self.assertEqual(self.client.get(self.url, {"from": "bad"}).status_code, 400)

    def test_duplicate_protection_including_missing_sequence(self):
        process_event(self.frame)
        for kind in ("log", "status"):
            self.assertEqual(process_event(self.frame, kind), kind + "_saved")
            self.assertEqual(process_event(self.frame, kind), "duplicate")
        self.assertEqual(DeviceEvent.objects.count(), 2)
        for instance in (Reading.objects.get(), Uplink.objects.get(), DeviceEvent.objects.first()):
            instance.pk = None
            with self.assertRaises(IntegrityError), transaction.atomic():
                instance.save(force_insert=True)
        Reading.objects.create(device=self.meter, time=self.time, seq=1)

    def test_dismiss_and_restore_are_personal(self):
        url = "/api/alerts/dismissed/"
        body = {"key": "1-leak", "label": "Example"}
        self.assertEqual(self.client.post(url, body).status_code, 201)
        self.assertEqual(self.client.post(url, body).status_code, 200)
        other = get_user_model().objects.create_user(username="two")
        self.client.force_authenticate(other)
        self.assertEqual(self.client.get(url).json(), [])
        self.assertEqual(self.client.post(url, body).status_code, 201)
        self.assertEqual(self.client.delete(url + "1-leak/").status_code, 204)
        self.assertEqual(self.client.get(url).json(), [])
        self.client.force_authenticate(self.viewer)
        self.assertEqual(len(self.client.get(url).json()), 1)

    @override_settings(CHIRPSTACK_USERNAME="test", CHIRPSTACK_PASSWORD="fixture",
                       CHIRPSTACK_SYNC_WORKERS=1)
    def test_stream_failures_and_partial_status(self):
        from django.core.cache import cache
        self.addCleanup(cache.delete, "chirpstack_last_sync")
        with patch("api.chirpstack._grpc_modules", return_value=[MagicMock() for _ in range(5)]), \
                patch("api.chirpstack._stream_device", side_effect=[RuntimeError(), RuntimeError(), ({}, 0)]), \
                patch("api.chirpstack.logger"):
            self.assertFalse(sync_from_chirpstack(["one"])["ok"])
            result = sync_from_chirpstack(["one", "two"])
            self.assertTrue(result["ok"])
            self.assertTrue(result["partial"])
            self.assertEqual(result["counts"]["device_error"], 1)
