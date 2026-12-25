from django.conf import settings
from django.db import migrations, models


def split_dismissals(apps, schema_editor):
    # Legacy rows have no owner. Preserve their visibility for each existing user.
    alerts = apps.get_model("api", "DismissedAlert").objects.using(schema_editor.connection.alias)
    users = apps.get_model(*settings.AUTH_USER_MODEL.split(".")).objects.using(schema_editor.connection.alias)
    ids = list(users.values_list("pk", flat=True))
    for alert in list(alerts.all()):
        if not ids:
            raise RuntimeError("Cannot assign existing dismissals without a user.")
        alerts.filter(pk=alert.pk).update(user_id=ids[0])
        for uid in ids[1:]:
            row = alerts.create(user_id=uid, key=alert.key, label=alert.label)
            alerts.filter(pk=row.pk).update(created_at=alert.created_at)


def merge_dismissals(apps, schema_editor):
    alerts = apps.get_model("api", "DismissedAlert").objects.using(schema_editor.connection.alias)
    seen = set()
    for row in list(alerts.order_by("-created_at", "-pk")):
        if row.key in seen:
            row.delete()
        seen.add(row.key)


class Migration(migrations.Migration):
    dependencies = [
        ("api", "0006_dismissedalert"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.AddConstraint("uplink", models.UniqueConstraint(
            fields=["device", "received_at", "f_cnt"], name="uniq_uplink_frame")),
        migrations.AddConstraint("reading", models.UniqueConstraint(
            fields=["device", "time", "seq"], name="uniq_reading_seq")),
        migrations.AddConstraint("reading", models.UniqueConstraint(
            fields=["device", "time"], condition=models.Q(seq__isnull=True), name="uniq_reading_no_seq")),
        migrations.AddConstraint("deviceevent", models.UniqueConstraint(
            fields=["device", "time", "kind"], name="uniq_device_event")),
        migrations.AlterField("dismissedalert", "key", models.CharField(max_length=200, verbose_name="Түлхүүр")),
        migrations.AddField("dismissedalert", "user", models.ForeignKey(
            settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True)),
        migrations.RunPython(split_dismissals, merge_dismissals),
        migrations.AlterField("dismissedalert", "user", models.ForeignKey(
            settings.AUTH_USER_MODEL, on_delete=models.CASCADE)),
        migrations.AddConstraint("dismissedalert", models.UniqueConstraint(
            fields=["user", "key"], name="uniq_user_dismissal")),
    ]
