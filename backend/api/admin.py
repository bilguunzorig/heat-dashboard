import csv

from django.contrib import admin
from django.contrib import messages
from django.http import HttpResponse
from django.utils import timezone

from .models import (
    Device,
    DeviceCommand,
    DeviceCompany,
    DeviceEvent,
    DeviceReportedInterval,
    Gateway,
    MeterInstallation,
    MeterInstallationEvent,
    MeterInstallationPhoto,
    NoNetworkInstallRequest,
    QRLink,
    Reading,
    ServiceLog,
    Uplink,
)


@admin.register(Device)
class DeviceAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "dev_eui",
        "name",
        "device_type",
        "device_status",
        "company",
        "is_active",
        "diameter",
        "customer_id",
        "layer",
        "last_seen_at",
    )
    list_display_links = ("id", "dev_eui")
    search_fields = ("dev_eui", "name", "meter_address", "application",
                     "customer_id", "address", "phone")
    list_filter = ("device_type", "device_status", "company", "is_active",
                   "factory", "diameter", "layer", "customer_category")
    list_editable = ("is_active",)
    list_per_page = 100
    ordering = ("-id",)
    actions = ("make_devices_active", "make_devices_inactive", "download_devices_csv")
    readonly_fields = ("created_at", "updated_at", "last_seen_at")

    @admin.action(description="Сонгосон төхөөрөмжүүдийг идэвхтэй болгох")
    def make_devices_active(self, request, queryset):
        updated = queryset.update(is_active=True)
        self.message_user(request, f"{updated} төхөөрөмж идэвхтэй боллоо.", messages.SUCCESS)

    @admin.action(description="Сонгосон төхөөрөмжүүдийг идэвхгүй болгох")
    def make_devices_inactive(self, request, queryset):
        updated = queryset.update(is_active=False)
        self.message_user(request, f"{updated} төхөөрөмж идэвхгүй боллоо.", messages.SUCCESS)

    @admin.action(description="Сонгосон төхөөрөмжүүдийг CSV файлаар татах")
    def download_devices_csv(self, request, queryset):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="devices.csv"'
        writer = csv.writer(response)
        writer.writerow([
            "id", "dev_eui", "name", "meter_address", "device_type", "device_status",
            "company", "is_active", "factory", "diameter", "customer_id", "layer",
            "customer_category", "address", "apartment", "phone", "last_seen_at",
        ])
        for device in queryset.select_related("company"):
            writer.writerow([
                device.id,
                device.dev_eui,
                device.name,
                device.meter_address,
                device.get_device_type_display(),
                device.get_device_status_display(),
                device.company.name if device.company else "",
                "Тийм" if device.is_active else "Үгүй",
                device.get_factory_display() if device.factory else "",
                device.diameter,
                device.customer_id,
                device.get_layer_display(),
                device.get_customer_category_display(),
                device.address,
                device.apartment,
                device.phone,
                device.last_seen_at.isoformat() if device.last_seen_at else "",
            ])
        return response


@admin.register(DeviceCompany)
class DeviceCompanyAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "plan", "plan_expires_at", "registry_number",
                    "is_active", "reserve_devices_enabled", "ai_analysis_enabled")
    list_display_links = ("id", "name")
    search_fields = ("name", "registry_number", "description")
    list_filter = ("plan", "is_active", "reserve_devices_enabled", "ai_analysis_enabled")
    list_per_page = 100
    ordering = ("name",)


@admin.register(Gateway)
class GatewayAdmin(admin.ModelAdmin):
    list_display = ("name", "gateway_eui", "status", "registered", "last_seen_at")
    list_display_links = ("name", "gateway_eui")
    search_fields = ("name", "gateway_eui")
    list_filter = ("status", "registered")
    filter_horizontal = ("companies",)
    list_per_page = 100
    ordering = ("name", "gateway_eui")


@admin.register(QRLink)
class QRLinkAdmin(admin.ModelAdmin):
    list_display = ("title", "short_code", "company", "target_url", "is_active", "scan_count")
    list_display_links = ("title", "short_code")
    search_fields = ("title", "short_code", "target_url", "company__name")
    list_filter = ("is_active", "company")
    list_per_page = 100
    ordering = ("-created_at",)


@admin.register(ServiceLog)
class ServiceLogAdmin(admin.ModelAdmin):
    list_display = ("id", "log", "created_at")
    search_fields = ("log",)
    list_per_page = 100
    ordering = ("-created_at",)
    readonly_fields = ("created_at", "updated_at")


@admin.register(DeviceReportedInterval)
class DeviceReportedIntervalAdmin(admin.ModelAdmin):
    list_display = ("device", "interval_minutes", "reported_at")
    search_fields = ("device__dev_eui", "device__name")
    list_filter = ("interval_minutes",)
    list_per_page = 100
    ordering = ("-reported_at",)
    readonly_fields = ("created_at",)


class MeterInstallationPhotoInline(admin.TabularInline):
    model = MeterInstallationPhoto
    extra = 1


@admin.register(MeterInstallation)
class MeterInstallationAdmin(admin.ModelAdmin):
    list_display = ("device", "installed_by", "installed_at", "no_network",
                    "last_gateway_name", "last_rssi", "last_snr")
    search_fields = ("device__dev_eui", "device__name", "installed_by",
                     "contract_number", "phone_number")
    list_filter = ("no_network", "installed_at")
    inlines = (MeterInstallationPhotoInline,)
    list_per_page = 100
    ordering = ("-installed_at", "-created_at")


@admin.register(MeterInstallationEvent)
class MeterInstallationEventAdmin(admin.ModelAdmin):
    list_display = ("device", "installed_by", "plan", "installed_at",
                    "no_network", "cancelled", "cancelled_at")
    search_fields = ("device__dev_eui", "device__name", "installed_by")
    list_filter = ("no_network", "cancelled")
    list_per_page = 100
    ordering = ("-installed_at", "-created_at")
    readonly_fields = ("created_at",)


@admin.register(NoNetworkInstallRequest)
class NoNetworkInstallRequestAdmin(admin.ModelAdmin):
    list_display = ("device_eui", "device", "requested_by", "status", "reason",
                    "created_at", "resolved_at")
    search_fields = ("device_eui", "device__name", "requested_by", "reason")
    list_filter = ("status",)
    list_per_page = 100
    ordering = ("-created_at",)
    actions = ("approve_requests", "reject_requests")

    @admin.action(description="Сонгосон хүсэлтийг зөвшөөрөх")
    def approve_requests(self, request, queryset):
        updated = queryset.filter(status=NoNetworkInstallRequest.Status.PENDING).update(
            status=NoNetworkInstallRequest.Status.APPROVED,
            resolved_at=timezone.now(),
            resolved_by=request.user.username,
        )
        self.message_user(request, f"{updated} хүсэлт зөвшөөрөгдлөө.", messages.SUCCESS)

    @admin.action(description="Сонгосон хүсэлтийг татгалзах")
    def reject_requests(self, request, queryset):
        updated = queryset.filter(status=NoNetworkInstallRequest.Status.PENDING).update(
            status=NoNetworkInstallRequest.Status.REJECTED,
            resolved_at=timezone.now(),
            resolved_by=request.user.username,
        )
        self.message_user(request, f"{updated} хүсэлт татгалзагдлаа.", messages.SUCCESS)


@admin.register(Reading)
class ReadingAdmin(admin.ModelAdmin):
    list_display = ("id", "device", "time", "supply_temp_c", "return_temp_c",
                    "accumulated_heat_kwh", "accumulated_flow_m3", "battery_v")
    list_filter = ("device",)
    date_hierarchy = "time"
    list_per_page = 100
    ordering = ("-time",)


@admin.register(Uplink)
class UplinkAdmin(admin.ModelAdmin):
    list_display = ("id", "device", "received_at", "f_cnt", "f_port", "rssi", "snr")
    list_filter = ("device",)
    list_per_page = 100
    ordering = ("-received_at",)


@admin.register(DeviceEvent)
class DeviceEventAdmin(admin.ModelAdmin):
    list_display = ("id", "device", "time", "kind")
    list_filter = ("kind", "device")
    list_per_page = 100
    ordering = ("-time",)


@admin.register(DeviceCommand)
class DeviceCommandAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "device",
        "command_type",
        "valve_request",
        "interval_minutes",
        "status",
        "sent_count",
        "source",
        "user_identifier",
        "sent_at",
        "resolved_at",
    )
    list_display_links = ("id",)
    list_filter = ("status", "command_type", "source")
    search_fields = ("device__dev_eui", "device__meter_address", "user_identifier")
    list_select_related = ("device",)
    list_per_page = 100
    ordering = ("-sent_at", "-id")
    readonly_fields = ("created_at",)
    fieldsets = (
        ("Командын мэдээлэл", {
            "fields": ("device", "command_type", "valve_request", "interval_minutes"),
        }),
        ("Төлөв ба бүртгэл", {
            "fields": (
                "status",
                "sent_count",
                "source",
                "user_identifier",
                "sent_at",
                "resolved_at",
                "created_at",
            ),
        }),
    )
import json
from collections import Counter

from django.contrib import messages
from django.contrib.admin.views.decorators import staff_member_required
from django.shortcuts import redirect, render
from django.urls import path

from .ingest import process_event


def _process_import_file(request, uploaded_file):
    try:
        text = uploaded_file.read().decode("utf-8-sig").strip()
    except UnicodeDecodeError:
        messages.error(request, "Файлыг унших боломжгүй (UTF-8 биш байна)")
        return None

    try:
        data = json.loads(text)
        events = data if isinstance(data, list) else [data]
    except json.JSONDecodeError:
        events = []
        for line in text.splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                events.append(json.loads(line))
            except json.JSONDecodeError:
                messages.error(request, "Энэ нь зөв JSON файл биш байна")
                return None

    counts = Counter()
    for event in events:
        if not isinstance(event, dict) or "deviceInfo" not in event:
            counts["error"] += 1
            continue
        try:
            counts[process_event(event)] += 1
        except Exception:
            counts["error"] += 1

    result = {"total": len(events), "counts": dict(counts)}
    messages.success(request, f"Нийт {result['total']} event боловсруулав")
    return result


@staff_member_required
def import_json_view(request):
    result = None
    if request.method == "POST" and request.FILES.get("file"):
        result = _process_import_file(request, request.FILES["file"])
        if result is None:
            return redirect("admin:import-data")

    return render(request, "admin/import_data.html", {"result": result, "title": "Дата оруулах"})


_original_get_urls = admin.site.get_urls


def _get_urls_with_import():
    return [path("import-data/", import_json_view, name="import-data")] + _original_get_urls()


admin.site.get_urls = _get_urls_with_import


_original_app_index = admin.site.app_index


def _app_index_with_import(request, app_label, extra_context=None):
    extra_context = dict(extra_context or {})
    if app_label == "api" and request.method == "POST" and request.FILES.get("file"):
        result = _process_import_file(request, request.FILES["file"])
        if result is not None:
            extra_context["import_result"] = result
    return _original_app_index(request, app_label, extra_context)


admin.site.app_index = _app_index_with_import


if not getattr(admin.site, "_import_on_index", False):
    _original_index = admin.site.index

    def _index_with_import(request, extra_context=None):
        extra_context = extra_context or {}
        if request.method == "POST" and request.FILES.get("file"):
            result = _process_import_file(request, request.FILES["file"])
            if result is not None:
                extra_context["import_result"] = result
        return _original_index(request, extra_context)

    admin.site.index = _index_with_import
    admin.site._import_on_index = True
