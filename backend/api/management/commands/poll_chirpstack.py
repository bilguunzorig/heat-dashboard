from django.core.management.base import BaseCommand

from api.chirpstack import sync_from_chirpstack


class Command(BaseCommand):
    help = "Pull current device events from ChirpStack once."

    def add_arguments(self, parser):
        parser.add_argument("--dev-eui", dest="dev_eui", default=None)

    def handle(self, *args, **options):
        result = sync_from_chirpstack(options["dev_eui"])
        if not result["ok"]:
            self.stderr.write("Sync failed: " + result.get("error", "unknown error"))
            return
        self.stdout.write(
            f"Processed {result['processed']} event(s) from "
            f"{result['devices']} device(s)."
        )
        for key, value in result["counts"].items():
            self.stdout.write(f"  {key}: {value}")
