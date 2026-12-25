from django.apps import AppConfig


class ApiConfig(AppConfig):
    """Register the API app and start its ChirpStack background services."""

    name = "api"

    def ready(self):
        from .chirpstack import start_background_sync

        start_background_sync()
