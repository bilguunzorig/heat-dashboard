from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class Device(models.Model):
    class DeviceType(models.TextChoices):
        COLD = "cold", "Хүйтэн"
        HOT = "hot", "Халуун"

    class DeviceStatus(models.TextChoices):
        OPEN = "open", "Нээлттэй"
        CLOSED = "closed", "Хаалттай"

    class Factory(models.TextChoices):
        ZHONGYI = "zhongyi", "1. Zhongyi Smart"
        KAIFENG = "kaifeng", "2. Kaifeng Shengda"
        DARKHAN = "darkhan", "3. Darkhan Ar Shand"
        TSAHIM = "tsahim", "4. Tsahim Alt LLC"

    class Diameter(models.TextChoices):
        DN15 = "DN15", "DN15"
        DN20 = "DN20", "DN20"
        DN25 = "DN25", "DN25"
        DN32 = "DN32", "DN32"
        DN40 = "DN40", "DN40"
        DN50 = "DN50", "DN50"
        DN80 = "DN80", "DN80"
        DN100 = "DN100", "DN100"
        DN150 = "DN150", "DN150"

    class Layer(models.TextChoices):
        L1 = "1", "Түвшин 1"
        L2 = "2", "Түвшин 2"
        L3 = "3", "Түвшин 3"
        L4 = "4", "Түвшин 4"
        L5 = "5", "Түвшин 5"

    class CustomerCategory(models.TextChoices):
        BUSINESS = "business", "ААН"
        HOUSEHOLD = "household", "Ахуй"

    dev_eui = models.CharField(max_length=16, unique=True)
    name = models.CharField(max_length=200, blank=True)
    meter_address = models.CharField(max_length=20, blank=True)
    application = models.CharField(max_length=200, blank=True)
    tenant = models.CharField(max_length=200, blank=True)
    device_profile = models.CharField(max_length=200, blank=True)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    company = models.ForeignKey(
        "DeviceCompany",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="devices",
        verbose_name="Компани",
    )
    device_type = models.CharField(
        max_length=10, choices=DeviceType.choices, default=DeviceType.HOT,
        verbose_name="Төхөөрөмжийн төрөл",
    )
    device_status = models.CharField(
        max_length=10, choices=DeviceStatus.choices, default=DeviceStatus.OPEN,
        verbose_name="Төхөөрөмжийн төлөв",
    )
    is_active = models.BooleanField(default=True, verbose_name="Идэвхитэй")
    factory = models.CharField(
        max_length=30, choices=Factory.choices, blank=True,
        verbose_name="Үйлдвэр",
    )
    diameter = models.CharField(
        max_length=10, choices=Diameter.choices, blank=True,
        verbose_name="Төхөөрөмжийн диаметр",
    )
    customer_id = models.CharField(max_length=100, blank=True, verbose_name="Хэрэглэгчийн ID")
    description = models.TextField(blank=True, verbose_name="Нэмэлт мэдээлэл")
    layer = models.CharField(
        max_length=2, choices=Layer.choices, default=Layer.L1,
        verbose_name="Төхөөрөмжийн түвшин",
    )
    address = models.CharField(max_length=255, blank=True, verbose_name="Хэрэглэгчийн хаяг")
    apartment = models.CharField(max_length=50, blank=True, verbose_name="Хэрэглэгчийн тоот")
    phone = models.CharField(max_length=30, blank=True, verbose_name="Хэрэглэгчийн утас")
    customer_category = models.CharField(
        max_length=12, choices=CustomerCategory.choices,
        default=CustomerCategory.HOUSEHOLD, verbose_name="Үндсэн төрөл",
    )

    class Meta:
        verbose_name = "Төхөөрөмж"
        verbose_name_plural = "Төхөөрөмжүүд"
        ordering = ["name", "dev_eui"]

    def __str__(self):
        return self.name or self.dev_eui


class Uplink(models.Model):
    device = models.ForeignKey(Device, on_delete=models.CASCADE, related_name="uplinks")
    received_at = models.DateTimeField()
    f_cnt = models.IntegerField()
    f_port = models.IntegerField(null=True)
    rssi = models.IntegerField(null=True)
    snr = models.FloatField(null=True)
    raw = models.JSONField()

    class Meta:
        indexes = [models.Index(fields=["device", "-received_at"])]
        constraints = [
            models.UniqueConstraint(fields=["device", "received_at", "f_cnt"], name="uniq_uplink_frame"),
        ]


class Reading(models.Model):
    device = models.ForeignKey(Device, on_delete=models.CASCADE, related_name="readings")
    time = models.DateTimeField()
    device_time = models.DateTimeField(null=True)
    seq = models.IntegerField(null=True)

    # Payload keys that describe measurements. A sequence alone is not a measurement.
    MEASUREMENTS = {
        "supply_temp_c": "supply_temp_c", "return_temp_c": "return_temp_c",
        "accumulated_heat_kwh": "accumulated_heat_kwh", "accumulated_flow_m3": "accumulated_flow_m3",
        "instantaneous_flow_m3h": "instantaneous_flow_m3h", "power_kw": "power_unit_kw",
        "working_hours": "working_hours", "battery_v": "battery_v",
    }
    ALARMS = ("empty_pipe", "leak_alarm", "temperature_error", "battery_undervoltage", "last_upload_failed")

    accumulated_heat_kwh = models.FloatField(null=True)
    accumulated_flow_m3 = models.FloatField(null=True)
    supply_temp_c = models.FloatField(null=True)
    return_temp_c = models.FloatField(null=True)
    instantaneous_flow_m3h = models.FloatField(null=True)
    power_kw = models.FloatField(null=True)
    working_hours = models.IntegerField(null=True)
    battery_v = models.FloatField(null=True)

    empty_pipe = models.BooleanField(default=False)
    leak_alarm = models.BooleanField(default=False)
    temperature_error = models.BooleanField(default=False)
    battery_undervoltage = models.BooleanField(default=False)
    last_upload_failed = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["device", "-time"])]
        # SQLite considers NULLs distinct. Protect reports without a sequence as well.
        constraints = [
            models.UniqueConstraint(fields=["device", "time", "seq"], name="uniq_reading_seq"),
            models.UniqueConstraint(fields=["device", "time"], condition=models.Q(seq__isnull=True),
                                    name="uniq_reading_no_seq"),
        ]


class DeviceEvent(models.Model):
    device = models.ForeignKey(Device, on_delete=models.CASCADE, related_name="events")
    time = models.DateTimeField()
    kind = models.CharField(max_length=20)
    payload = models.JSONField()

    class Meta:
        indexes = [models.Index(fields=["device", "-time"])]
        constraints = [
            models.UniqueConstraint(fields=["device", "time", "kind"], name="uniq_device_event"),
        ]


class DeviceCommand(models.Model):
    class CommandType(models.TextChoices):
        VALVE = "valve", "Хавхлага"
        INTERVAL = "interval", "Интервал"

    class ValveRequest(models.TextChoices):
        OPEN = "open", "open"
        CLOSE = "close", "close"

    class Status(models.TextChoices):
        PENDING = "pending", "Хүлээгдэж байна"
        CONFIRMED = "confirmed", "Баталгаажсан"
        CANCELLED = "cancelled", "Цуцлагдсан"

    device = models.ForeignKey(
        Device,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="commands",
        verbose_name="Төхөөрөмж",
    )
    command_type = models.CharField(
        max_length=20,
        choices=CommandType.choices,
        verbose_name="Төрөл",
    )
    valve_request = models.CharField(
        max_length=10,
        choices=ValveRequest.choices,
        blank=True,
        verbose_name="Хавхлагын хүсэлт",
    )
    interval_minutes = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Интервал (минут)",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING,
        verbose_name="Төлөв",
    )
    sent_count = models.PositiveIntegerField(default=0, verbose_name="Илгээсэн тоо")
    source = models.CharField(max_length=50, default="Веб", verbose_name="Эх сурвалж")
    user_identifier = models.CharField(max_length=100, blank=True, verbose_name="Хэрэглэгч")
    sent_at = models.DateTimeField(null=True, blank=True, verbose_name="Илгээсэн")
    resolved_at = models.DateTimeField(null=True, blank=True, verbose_name="Шийдэгдсэн")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")

    class Meta:
        verbose_name = "Тоолуурын команд"
        verbose_name_plural = "Тоолуурын командууд"
        ordering = ["-sent_at", "-id"]

    def __str__(self):
        return f"{self.get_command_type_display()} #{self.pk}"


class DeviceCompany(models.Model):
    class Plan(models.TextChoices):
        NONE = "none", "Багцгүй"
        BASIC = "basic", "Basic"
        ADVANCED = "advanced", "Advanced"
        TRIAL = "trial", "Free Trial"

    name = models.CharField(max_length=200, unique=True, verbose_name="Нэр")
    token = models.CharField(max_length=64, blank=True, verbose_name="Token")
    registry_number = models.CharField(max_length=50, blank=True, verbose_name="Регистрийн дугаар")
    description = models.TextField(blank=True, verbose_name="Тайлбар")
    plan = models.CharField(
        max_length=20, choices=Plan.choices, default=Plan.NONE, verbose_name="Компаний багц"
    )
    plan_expires_at = models.DateField(null=True, blank=True, verbose_name="Багцын дуусах хугацаа")
    is_active = models.BooleanField(default=True, verbose_name="Идэвхтэй эсэх")
    reserve_devices_enabled = models.BooleanField(default=False, verbose_name="Нөөц тоолуур харуулах")
    reserve_hot_only = models.BooleanField(default=False, verbose_name="Зөвхөн халуун тоолуур нөөцөд тооцох")
    ai_analysis_enabled = models.BooleanField(default=False, verbose_name="AI дүн шинжилгээ харуулах")
    latitude = models.FloatField(null=True, blank=True, verbose_name="Өргөрөг")
    longitude = models.FloatField(null=True, blank=True, verbose_name="Уртраг")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн")

    class Meta:
        verbose_name = "Компани"
        verbose_name_plural = "Компаниуд"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Gateway(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active", "Идэвхтэй"
        INACTIVE = "inactive", "Идэвхгүй"
        UNKNOWN = "unknown", "Тодорхойгүй"

    name = models.CharField(max_length=200, verbose_name="Нэр")
    gateway_eui = models.CharField(max_length=32, unique=True, verbose_name="Gateway дугаар")
    latitude = models.FloatField(null=True, blank=True, validators=[MinValueValidator(-90), MaxValueValidator(90)])
    longitude = models.FloatField(null=True, blank=True, validators=[MinValueValidator(-180), MaxValueValidator(180)])
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.UNKNOWN, verbose_name="Төлөв")
    companies = models.ManyToManyField(
        DeviceCompany, blank=True, related_name="gateways", verbose_name="Зөвшөөрөгдсөн компаниуд"
    )
    registered = models.BooleanField(default=False, verbose_name="Системд бүртгэлтэй эсэх")
    last_seen_at = models.DateTimeField(null=True, blank=True, verbose_name="Сүүлд шинэчилсэн")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн")

    class Meta:
        verbose_name = "Gateway"
        verbose_name_plural = "Gateway-ууд"
        ordering = ["name", "gateway_eui"]

    def __str__(self):
        return self.name or self.gateway_eui


class QRLink(models.Model):
    title = models.CharField(max_length=200, blank=True, verbose_name="Гарчиг")
    short_code = models.CharField(max_length=50, unique=True, verbose_name="Богино код")
    company = models.ForeignKey(
        DeviceCompany, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="qr_links", verbose_name="Компани",
    )
    target_url = models.URLField(verbose_name="Чиглүүлэх URL")
    is_active = models.BooleanField(default=True, verbose_name="Идэвхтэй эсэх")
    scan_count = models.PositiveIntegerField(default=0, verbose_name="Уншуулсан тоо")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Үүсгэсэн")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн")

    class Meta:
        verbose_name = "QR холбоос"
        verbose_name_plural = "QR холбоосууд"
        ordering = ["-created_at"]

    def __str__(self):
        return self.title or self.short_code


class ServiceLog(models.Model):
    log = models.TextField(verbose_name="Log")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн")

    class Meta:
        verbose_name = "Service лог"
        verbose_name_plural = "Service логууд"
        ordering = ["-created_at"]

    def __str__(self):
        return self.log[:80]


class DeviceReportedInterval(models.Model):
    device = models.ForeignKey(
        Device, on_delete=models.CASCADE, related_name="reported_intervals",
        verbose_name="Төхөөрөмж",
    )
    interval_minutes = models.PositiveIntegerField(verbose_name="Интервал (минут)")
    reported_at = models.DateTimeField(verbose_name="Мэдээлсэн огноо")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")

    class Meta:
        verbose_name = "Тоолуурын мэдээлсэн интервал"
        verbose_name_plural = "Тоолуурын мэдээлсэн интервал"
        ordering = ["-reported_at"]

    def __str__(self):
        return f"{self.device} · {self.interval_minutes} мин"


class MeterInstallation(models.Model):
    device = models.OneToOneField(
        Device, on_delete=models.CASCADE, related_name="installation",
        verbose_name="Төхөөрөмж",
    )
    installed_by = models.CharField(max_length=100, blank=True, verbose_name="Суурилуулсан хэрэглэгч")
    installed_at = models.DateTimeField(null=True, blank=True, verbose_name="Суурилуулсан огноо")
    contract_number = models.CharField(max_length=100, blank=True, verbose_name="Гэрээний дугаар")
    phone_number = models.CharField(max_length=30, blank=True, verbose_name="Утасны дугаар")
    latitude = models.FloatField(null=True, blank=True, verbose_name="Өргөрөг")
    longitude = models.FloatField(null=True, blank=True, verbose_name="Уртраг")
    no_network = models.BooleanField(default=False, verbose_name="Сүлжээгүй байршилд суурилуулсан")
    last_gateway_name = models.CharField(max_length=200, blank=True, verbose_name="Сүүлийн Gateway")
    last_rssi = models.IntegerField(null=True, blank=True, verbose_name="Сүүлийн RSSI")
    last_snr = models.FloatField(null=True, blank=True, verbose_name="Сүүлийн SNR")
    photo = models.FileField(upload_to="installations/", blank=True, verbose_name="Зураг")
    certificate_photo = models.FileField(
        upload_to="installations/certificates/", blank=True, verbose_name="Гэрчилгээний зураг"
    )
    note = models.TextField(blank=True, verbose_name="Тэмдэглэл")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Шинэчилсэн")

    class Meta:
        verbose_name = "Тоолуурын суурилуулалтын бүртгэл"
        verbose_name_plural = "Тоолуурын суурилуулалтын бүртгэлүүд"
        ordering = ["-installed_at", "-created_at"]

    def __str__(self):
        return self.device.name or self.device.dev_eui


class MeterInstallationPhoto(models.Model):
    class Kind(models.TextChoices):
        METER = "meter", "Тоолуур"
        CERTIFICATE = "certificate", "Гэрчилгээ"
        OTHER = "other", "Бусад"

    installation = models.ForeignKey(
        MeterInstallation, on_delete=models.CASCADE, related_name="photos",
        verbose_name="Суурилуулалт",
    )
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.METER, verbose_name="Төрөл")
    image = models.FileField(upload_to="installations/photos/", verbose_name="Зураг")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Орсон огноо")

    class Meta:
        verbose_name = "Суурилуулалтын зураг"
        verbose_name_plural = "Суурилуулалтын зургууд"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.installation} · {self.get_kind_display()}"


class MeterInstallationEvent(models.Model):
    device = models.ForeignKey(
        Device, on_delete=models.CASCADE, related_name="installation_events",
        verbose_name="Төхөөрөмж",
    )
    installed_by = models.CharField(max_length=100, blank=True, verbose_name="Суурилуулсан хэрэглэгч")
    plan = models.CharField(max_length=100, blank=True, verbose_name="Төлөвлөгөө")
    installed_at = models.DateTimeField(null=True, blank=True, verbose_name="Суурилуулсан огноо")
    no_network = models.BooleanField(default=False, verbose_name="Сүлжээгүй байршилд суурилуулсан")
    cancelled = models.BooleanField(default=False, verbose_name="Цуцлагдсан эсэх")
    cancelled_at = models.DateTimeField(null=True, blank=True, verbose_name="Цуцалсан огноо")
    note = models.TextField(blank=True, verbose_name="Тэмдэглэл")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Бүртгэсэн")

    class Meta:
        verbose_name = "Суурилуулалтын түүх"
        verbose_name_plural = "Суурилуулалтын түүх"
        ordering = ["-installed_at", "-created_at"]

    def __str__(self):
        return f"{self.device} · {self.installed_at or self.created_at}"


class NoNetworkInstallRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Хүлээгдэж байна"
        APPROVED = "approved", "Зөвшөөрсөн"
        REJECTED = "rejected", "Татгалзсан"

    device = models.ForeignKey(
        Device, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="no_network_requests", verbose_name="Төхөөрөмж",
    )
    device_eui = models.CharField(max_length=16, verbose_name="Device EUI")
    requested_by = models.CharField(max_length=100, blank=True, verbose_name="Хүсэлт гаргасан")
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PENDING, verbose_name="Төлөв"
    )
    reason = models.TextField(blank=True, verbose_name="Шалтгаан")
    resolved_by = models.CharField(max_length=100, blank=True, verbose_name="Шийдвэрлэсэн")
    decision_note = models.TextField(blank=True, verbose_name="Шийдвэрийн тэмдэглэл")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Үүсгэсэн")
    resolved_at = models.DateTimeField(null=True, blank=True, verbose_name="Шийдвэрлэсэн огноо")

    class Meta:
        verbose_name = "Сүлжээгүй суурилуулах хүсэлт"
        verbose_name_plural = "Сүлжээгүй суурилуулах хүсэлтүүд"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.device_eui} · {self.get_status_display()}"


class DismissedAlert(models.Model):
    """An alert the user chose to hide on the /alerts page."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    key = models.CharField(max_length=200, verbose_name="Түлхүүр")
    label = models.CharField(max_length=300, blank=True, verbose_name="Тайлбар")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Хассан")

    class Meta:
        verbose_name = "Хасагдсан мэдэгдэл"
        verbose_name_plural = "Хасагдсан мэдэгдлүүд"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["user", "key"], name="uniq_user_dismissal"),
        ]

    def __str__(self):
        return self.label or self.key

