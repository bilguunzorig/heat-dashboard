import json
from collections import Counter

from django.core.management.base import BaseCommand

from api.ingest import process_event


class Command(BaseCommand):
    help = "ChirpStack-ийн JSON файлыг DB рүү оруулна"

    def add_arguments(self, parser):
        parser.add_argument("path")

    def handle(self, *args, **opts):
        with open(opts["path"], encoding="utf-8") as f:
            text = f.read().strip()
        try:
            data = json.loads(text)
            events = data if isinstance(data, list) else [data]
        except json.JSONDecodeError:
            events = [json.loads(line) for line in text.splitlines() if line.strip()]

        counts = Counter(process_event(e) for e in events)
        for k, v in sorted(counts.items()):
            self.stdout.write(f"{k}: {v}")
        self.stdout.write(self.style.SUCCESS(f"Нийт {len(events)} event боловсруулав"))