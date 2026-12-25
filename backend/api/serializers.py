from django.contrib.auth import get_user_model  # Get the active user model (custom or default).
from django.contrib.auth.password_validation import validate_password  # Django's password rules.
from django.core.exceptions import ValidationError as DjangoValidationError  # Django's error type (aliased).
from django.db import IntegrityError, transaction  # DB errors + atomic blocks.
from rest_framework import serializers  # DRF: turns models into JSON and validates input.

from .models import Device, Reading  # The two models exposed through the API.

# ---------- Registration (public sign-up) ----------


class UserRegistrationSerializer(serializers.Serializer):  # Validates a public sign-up form.
    email = serializers.EmailField(max_length=150)  # Login is the email address.
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)  # Never returned; min 8 chars.

    def validate_email(self, value):  # Normalise and check the email is free.
        email = value.lower()  # Store lowercase to avoid duplicates.
        user_model = get_user_model()  # Current user class.
        if user_model.objects.filter(email__iexact=email).exists():  # Email already used?
            raise serializers.ValidationError("Энэ имэйлээр бүртгэл үүссэн байна.")  # "Already registered."
        if user_model.objects.filter(username__iexact=email).exists():  # Username already used?
            raise serializers.ValidationError("Энэ имэйлээр бүртгэл үүссэн байна.")  # Same message.
        return email  # Return the cleaned value.

    def validate(self, attrs):  # Whole-form validation (password strength).
        user_model = get_user_model()  # Current user class.
        user = user_model(username=attrs["email"], email=attrs["email"])  # Throwaway user for validators.
        try:  # Password may be too weak.
            validate_password(attrs["password"], user)  # Run Django's password rules.
        except DjangoValidationError as error:  # Rules failed.
            raise serializers.ValidationError({"password": error.messages}) from error  # Return per-field errors.
        return attrs  # Pass the cleaned data on.

    def create(self, validated_data):  # Actually create the user.
        user_model = get_user_model()  # Current user class.
        try:  # Catch a race-condition duplicate.
            with transaction.atomic():  # All-or-nothing DB block.
                return user_model.objects.create_user(  # Create the account.
                    username=validated_data["email"],  # Username = email.
                    email=validated_data["email"],  # Email.
                    password=validated_data["password"],  # Hashed automatically.
                    is_staff=False,  # New sign-ups are normal users.
                    is_superuser=False,  # Never an admin.
                    is_active=True,  # Can log in right away.
                )
        except IntegrityError as error:  # Duplicate slipped through.
            raise serializers.ValidationError(  # Friendly error.
                {"email": "Энэ имэйлээр бүртгэл үүссэн байна."}  # "Already registered."
            ) from error

# ---------- Staff-only user management ----------


class AdminUserSerializer(serializers.ModelSerializer):  # Read/update users (staff only).
    class Meta:  # Model + field config.
        model = get_user_model()  # The active user model.
        fields = ["id", "username", "email", "is_staff", "is_active",  # Fields returned.
                  "date_joined", "last_login"]  # Extra read-only info.
        read_only_fields = ["id", "username", "email", "date_joined", "last_login"]  # Can't change these.


class AdminUserCreateSerializer(serializers.Serializer):  # Staff creates a user.
    email = serializers.EmailField(max_length=150)  # Login email.
    password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)  # Initial password.
    is_staff = serializers.BooleanField(required=False, default=False)  # Can this user be staff?

    def validate_email(self, value):  # Normalise and check for duplicates.
        email = value.lower()  # Lowercase.
        user_model = get_user_model()  # Current user class.
        if (user_model.objects.filter(email__iexact=email).exists()  # Email taken?
                or user_model.objects.filter(username__iexact=email).exists()):  # Or username taken?
            raise serializers.ValidationError("Энэ имэйлээр бүртгэл үүссэн байна.")  # "Already registered."
        return email  # Clean value.

    def validate(self, attrs):  # Password strength check.
        user_model = get_user_model()  # Current user class.
        user = user_model(username=attrs["email"], email=attrs["email"])  # Throwaway user.
        try:  # Weak password?
            validate_password(attrs["password"], user)  # Django rules.
        except DjangoValidationError as error:  # Rules failed.
            raise serializers.ValidationError({"password": error.messages}) from error  # Per-field error.
        return attrs  # Pass on.

    def create(self, validated_data):  # Create the account.
        return get_user_model().objects.create_user(  # Create user.
            username=validated_data["email"],  # Username = email.
            email=validated_data["email"],  # Email.
            password=validated_data["password"],  # Hashed password.
            is_staff=validated_data.get("is_staff", False),  # Staff flag from the form.
            is_superuser=False,  # Never superuser.
            is_active=True,  # Enabled.
        )

# ---------- Device data exposed to the app ----------


class ReadingSerializer(serializers.ModelSerializer):  # One meter reading as JSON.
    rssi = serializers.SerializerMethodField()  # Computed from the matching uplink.
    snr = serializers.SerializerMethodField()  # Computed from the matching uplink.

    class Meta:  # Model + field config.
        model = Reading  # The Reading table.
        exclude = ["device"]  # Everything except the internal foreign key.

    def _uplink(self, obj):  # Find the uplink with the same timestamp.
        return self.context.get("uplinks", {}).get(obj.time)  # Lookup map passed in by DeviceSerializer.

    def get_rssi(self, obj):  # RSSI value (signal strength, dBm).
        u = self._uplink(obj)  # Matching uplink.
        return u.rssi if u else getattr(obj, "rssi", None)  # Value or null.

    def get_snr(self, obj):  # SNR value (signal quality, dB).
        u = self._uplink(obj)  # Matching uplink.
        return u.snr if u else getattr(obj, "snr", None)  # Value or null.


class DeviceSerializer(serializers.ModelSerializer):  # One device + its newest reading.
    temperatures_stuck = serializers.SerializerMethodField()
    latest = serializers.SerializerMethodField()  # Newest reading, nested.

    class Meta:  # Model + field config.
        model = Device  # The Device table.
        fields = ["id", "dev_eui", "name", "meter_address", "application",  # Identity fields.
                  "device_profile", "latitude", "longitude", "last_seen_at", "latest", "temperatures_stuck"]  # Plus location + latest reading.

    def get_latest(self, obj):
        return ReadingSerializer(obj.recent[0]).data if obj.recent else None

    def get_temperatures_stuck(self, obj):
        if len(obj.recent) < 5:
            return False
        pairs = {(r.supply_temp_c, r.return_temp_c) for r in obj.recent}
        return len(pairs) == 1 and None not in next(iter(pairs))
