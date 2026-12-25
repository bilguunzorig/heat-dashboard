from api.management.commands.poll_chirpstack import Command as TelemetryCommand


class Command(TelemetryCommand):
    help = "Pull current device readings from the upstream telemetry service once."
