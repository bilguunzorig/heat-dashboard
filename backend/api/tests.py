import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from .models import Device, DeviceCommand, Gateway, Reading, Uplink


class GatewayOverviewTests(TestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.delete("gateway-history-v1")
        self.addCleanup(cache.delete, "gateway-history-v1")
        self.client = APIClient()
        self.url = reverse("gateway-overview")

    def test_requires_staff(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.client.force_authenticate(get_user_model()(is_staff=False))
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_device_scope_filters_before_history_limit_and_excludes_unrelated_gateways(self):
        from datetime import timedelta
        from django.core.cache import cache
        from django.utils import timezone

        self.client.force_authenticate(get_user_model()(is_staff=True))
        first, other, empty = [Device.objects.create(dev_eui=eui) for eui in ("first", "other", "empty")]
        for meter in (first, other, empty):
            self.addCleanup(cache.delete, f"gateway-history-v1:device:{meter.pk}")
        now = timezone.now()
        Gateway.objects.create(gateway_eui="shared", name="Roof", last_seen_at=now)
        Gateway.objects.create(gateway_eui="unused", name="Lobby")
        Uplink.objects.create(device=first, received_at=now - timedelta(days=10), f_cnt=0, raw={
            "rxInfo": [{"gatewayId": "shared", "rssi": -87}, {"gatewayId": "first-only"}],
        })
        Uplink.objects.bulk_create([
            Uplink(device=other, received_at=now - timedelta(minutes=i), f_cnt=i, raw={
                "rxInfo": [{"gatewayId": "shared", "rssi": -62}, {"gatewayId": "other-only"}],
            }) for i in range(50)
        ])
        self.assertEqual(len(self.client.get(self.url).json()), 4)
        scoped = self.client.get(self.url, {"device_id": first.pk}).json()
        self.assertEqual([g["gateway_eui"] for g in scoped], ["first-only", "shared"])
        self.assertEqual(scoped[1]["name"], "Roof")
        self.assertEqual(scoped[1]["status"], "inactive")
        self.assertEqual(scoped[1]["uplinks"], 1)
        self.assertEqual(scoped[1]["samples"][0]["rssi"], -87)
        self.assertEqual(self.client.get(self.url, {"device_id": empty.pk}).json(), [])
        self.assertEqual(self.client.get(self.url, {"device_id": "invalid"}).status_code, 400)
        other_data = self.client.get(self.url, {"device_id": other.pk}).json()
        self.assertEqual([g["gateway_eui"] for g in other_data], ["other-only", "shared"])
        self.assertEqual(other_data[1]["uplinks"], 50)
        self.assertEqual(len(self.client.get(self.url).json()), 4)

    def test_each_receiver_has_its_own_signal_location_and_history(self):
        from datetime import timedelta
        from django.utils import timezone

        self.client.force_authenticate(get_user_model()(is_staff=True))
        meter = Device.objects.create(dev_eui="meter", latitude=2, longitude=1)
        now = timezone.now()
        Uplink.objects.create(device=meter, received_at=now - timedelta(days=10), f_cnt=1, raw={
            "rxInfo": [
                {"gatewayId": "AA", "rssi": -64, "location": {"latitude": 47.9, "longitude": 106.9}},
                {"gatewayId": "bb", "rssi": -81, "location": {}},
            ],
            "object": {"supply_temp_c": 22.4},
        })
        Uplink.objects.create(device=meter, received_at=now, f_cnt=2, raw={
            "rxInfo": [{"gatewayId": "aa", "rssi": -68, "location": {"latitude": 0, "longitude": 0}}],
        })
        first, second = self.client.get(self.url).json()
        self.assertEqual(first["status"], "active")
        self.assertEqual(first["uplinks"], 2)
        self.assertEqual(first["meter_count"], 1)
        self.assertEqual(first["latitude"], 47.9)
        self.assertEqual(first["samples"][0]["rssi"], -68)
        self.assertEqual(second["status"], "inactive")
        self.assertIsNone(second["latitude"])
        self.assertEqual(second["samples"][0]["rssi"], -81)
        self.assertEqual(second["samples"][0]["supply"], 22.4)
        Gateway.objects.create(name="East", gateway_eui="BB", latitude=48, longitude=107)
        updated = self.client.get(self.url).json()
        self.assertEqual(len(updated), 2)
        self.assertEqual(updated[1]["name"], "East")
        self.assertEqual(updated[1]["longitude"], 107)


class AdminImportTests(TestCase):
    def setUp(self):
        user = get_user_model().objects.create_superuser(
            username="admin",
            email="admin@example.com",
            password="test-password",
        )
        self.client.force_login(user)
        self.url = reverse("admin:app_list", kwargs={"app_label": "api"})

    def test_api_app_index_keeps_model_links_and_shows_import_form(self):
        response = self.client.get(self.url)

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'name="file"')
        self.assertEqual(response.content.count(b'type="file"'), 1)
        self.assertContains(response, 'href="/admin/api/"')
        self.assertContains(response, reverse("admin:api_device_changelist"))
        self.assertContains(response, reverse("admin:api_reading_changelist"))

    def test_api_app_index_processes_uploaded_json(self):
        event = {
            "deviceInfo": {"devEui": "0123456789ABCDEF"},
            "time": "2026-12-01T08:00:00.000000Z",
            "fPort": 0,
            "fCnt": 1,
            "object": {"empty": True},
        }
        uploaded_file = SimpleUploadedFile(
            "events.json",
            json.dumps(event).encode("utf-8"),
            content_type="application/json",
        )

        response = self.client.post(self.url, {"file": uploaded_file})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["import_result"]["total"], 1)
        self.assertEqual(response.context["import_result"]["counts"], {"saved": 1})
        self.assertEqual(Uplink.objects.get().raw, event)
        self.assertFalse(Reading.objects.exists())

    def test_device_commands_admin_list_shows_command_history(self):
        device = Device.objects.create(dev_eui="0123456789ABCDEF")
        DeviceCommand.objects.create(
            device=device,
            command_type=DeviceCommand.CommandType.VALVE,
            valve_request=DeviceCommand.ValveRequest.CLOSE,
            status=DeviceCommand.Status.PENDING,
            sent_count=1,
            user_identifier="99435040",
        )

        response = self.client.get(reverse("admin:api_devicecommand_changelist"))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Тоолуурын командууд")
        self.assertContains(response, "Хавхлагын хүсэлт")
        self.assertContains(response, "Хүлээгдэж байна")
        self.assertContains(response, "99435040")

    def test_admin_can_record_command_history_without_sending_it(self):
        device = Device.objects.create(dev_eui="0123456789ABCDEF")

        response = self.client.post(
            reverse("admin:api_devicecommand_add"),
            {
                "device": str(device.pk),
                "command_type": DeviceCommand.CommandType.VALVE,
                "valve_request": DeviceCommand.ValveRequest.CLOSE,
                "interval_minutes": "",
                "status": DeviceCommand.Status.PENDING,
                "sent_count": "1",
                "source": "Веб",
                "user_identifier": "99435040",
                "sent_at": "",
                "resolved_at": "",
                "_save": "Save",
            },
        )

        self.assertEqual(response.status_code, 302)
        command = DeviceCommand.objects.get(device=device)
        self.assertEqual(command.valve_request, DeviceCommand.ValveRequest.CLOSE)
        self.assertEqual(command.sent_count, 1)


class UserRegistrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.url = reverse("user-register")
        self.password = "Meter-Access-94!Delta"

    def test_registration_creates_a_regular_user_and_returns_tokens(self):
        response = self.client.post(
            self.url,
            {"email": "New.User@example.com", "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        user = get_user_model().objects.get(email="new.user@example.com")
        self.assertEqual(user.username, "new.user@example.com")
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)

    def test_registration_rejects_an_existing_email_case_insensitively(self):
        get_user_model().objects.create_user(
            username="existing@example.com",
            email="existing@example.com",
            password=self.password,
        )

        response = self.client.post(
            self.url,
            {"email": "Existing@Example.com", "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("email", response.data)

    def test_registration_rejects_weak_passwords(self):
        response = self.client.post(
            self.url,
            {"email": "new.user@example.com", "password": "password"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.data)

    def test_regular_user_can_log_in_with_email_but_cannot_upload_data(self):
        user = get_user_model().objects.create_user(
            username="member@example.com",
            email="member@example.com",
            password=self.password,
        )

        login_response = self.client.post(
            "/api/auth/login/",
            {"username": "MEMBER@example.com", "password": self.password},
            format="json",
        )
        self.assertEqual(login_response.status_code, 200)

        self.client.force_authenticate(user=user)
        user_response = self.client.get(reverse("current-user"))
        upload_response = self.client.post("/api/ingest/upload/", {})

        self.assertEqual(user_response.status_code, 200)
        self.assertFalse(user_response.data["is_staff"])
        self.assertEqual(user_response.data["email"], user.email)
        self.assertEqual(user_response.data["username"], user.username)
        self.assertEqual(upload_response.status_code, 403)

    def test_device_api_requires_authentication(self):
        response = self.client.get("/api/devices/")

        self.assertEqual(response.status_code, 401)

    def test_regular_user_cannot_create_or_delete_devices(self):
        user = get_user_model().objects.create_user(
            username="viewer@example.com",
            email="viewer@example.com",
            password=self.password,
        )
        device = Device.objects.create(dev_eui="0123456789ABCDEF")
        self.client.force_authenticate(user=user)

        create_response = self.client.post(
            "/api/devices/",
            {"dev_eui": "FEDCBA9876543210"},
            format="json",
        )
        delete_response = self.client.delete(f"/api/devices/{device.pk}/")

        self.assertEqual(create_response.status_code, 405)
        self.assertEqual(delete_response.status_code, 405)
        self.assertTrue(Device.objects.filter(pk=device.pk).exists())


class ChirpStackSyncTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.result = {
            "ok": True,
            "devices": 1,
            "processed": 2,
            "counts": {"reading_new": 1, "status_new": 1},
        }

    def test_sync_requires_authentication(self):
        with patch("api.views_sync.sync_from_chirpstack", return_value=self.result) as sync:
            response = self.client.post("/api/sync/", {}, format="json")

        self.assertEqual(response.status_code, 401)
        sync.assert_not_called()

    def test_regular_user_cannot_sync(self):
        user = get_user_model().objects.create_user(
            username="viewer@example.com",
            email="viewer@example.com",
            password="Meter-Access-94!Delta",
        )
        self.client.force_authenticate(user=user)

        with patch("api.views_sync.sync_from_chirpstack", return_value=self.result) as sync:
            response = self.client.post("/api/sync/", {}, format="json")

        self.assertEqual(response.status_code, 403)
        sync.assert_not_called()

    def test_admin_can_sync(self):
        user = get_user_model().objects.create_superuser(
            username="admin@example.com",
            email="admin@example.com",
            password="Meter-Access-94!Delta",
        )
        self.client.force_authenticate(user=user)

        with patch("api.views_sync.sync_from_chirpstack", return_value=self.result) as sync:
            response = self.client.post("/api/sync/", {"dev_eui": "0000000000000001"}, format="json")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data, self.result)
        sync.assert_called_once_with("0000000000000001")


class AdminUserApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.password = "Meter-Access-94!Delta"
        self.admin = get_user_model().objects.create_superuser(
            username="admin@example.com",
            email="admin@example.com",
            password=self.password,
        )

    def test_regular_user_cannot_manage_users(self):
        viewer = get_user_model().objects.create_user(
            username="viewer@example.com",
            email="viewer@example.com",
            password=self.password,
        )
        self.client.force_authenticate(user=viewer)

        response = self.client.get("/api/users/")

        self.assertEqual(response.status_code, 403)

    def test_admin_can_list_and_create_users(self):
        self.client.force_authenticate(user=self.admin)

        listed = self.client.get("/api/users/")
        created = self.client.post(
            "/api/users/",
            {
                "email": "new.staff@example.com",
                "password": self.password,
                "is_staff": True,
            },
            format="json",
        )

        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data[0]["email"], "admin@example.com")
        self.assertEqual(created.status_code, 201)
        user = get_user_model().objects.get(email="new.staff@example.com")
        self.assertTrue(user.is_staff)
        self.assertFalse(user.is_superuser)
        self.assertNotIn("password", created.data)

    def test_admin_can_promote_a_user_but_not_change_their_own_role(self):
        target = get_user_model().objects.create_user(
            username="member@example.com",
            email="member@example.com",
            password=self.password,
        )
        self.client.force_authenticate(user=self.admin)

        promoted = self.client.patch(
            f"/api/users/{target.pk}/", {"is_staff": True}, format="json"
        )
        self_target = self.client.patch(
            f"/api/users/{self.admin.pk}/", {"is_staff": False}, format="json"
        )

        self.assertEqual(promoted.status_code, 200)
        target.refresh_from_db()
        self.assertTrue(target.is_staff)
        self.assertEqual(self_target.status_code, 400)


class SystemStatusTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_status_requires_authentication(self):
        response = self.client.get("/api/status/")
        self.assertEqual(response.status_code, 401)

    def test_status_returns_counts_and_sync_settings(self):
        user = get_user_model().objects.create_user(
            username="viewer@example.com",
            email="viewer@example.com",
            password="Meter-Access-94!Delta",
        )
        self.client.force_authenticate(user=user)

        response = self.client.get("/api/status/")

        self.assertEqual(response.status_code, 200)
        self.assertIn("devices", response.data)
        self.assertIn("readings", response.data)
        self.assertIn("sync_interval", response.data)
