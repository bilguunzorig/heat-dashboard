"use client"; // Client component: needs hooks, browser timers and the API token.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react"; // React hooks + CSS typing.
import {
  AlertOctagon, // Icon for the "danger" severity.
  AlertTriangle, // Icon for the "warning" severity.
  BellOff, // Icon shown when there are no alerts.
  Clock3, // Clock icon for the alert timestamp.
  Cpu, // Chip icon for the device name.
  Info, // Icon for the "info" severity.
  RefreshCw, // Icon for the refresh button.
  RotateCcw, // Icon for restoring a hidden alert.
  EyeOff,
} from "lucide-react"; // Icon library used across the app.

import {
  dismissAlert, // POST /alerts/dismissed/.
  fmtTime, // Formats an ISO timestamp in Ulaanbaatar time.
  getDismissedAlerts, // GET /alerts/dismissed/.
  getDevices, // GET /devices/ -> Device[] with the latest reading.
  getSystemStatus, // GET /status/ -> sync health.
  restoreAlert, // DELETE /alerts/dismissed/{key}/.
  type Device, // TypeScript type for a device.
  type DismissedAlert, // TypeScript type for a hidden alert.
  type Reading, // TypeScript type for one reading.
  type SystemStatus, // TypeScript type for the system status.
} from "@/lib/api"; // Shared API client.
import { staleReading, syncHealth } from "@/lib/system";
import { useI18n } from "@/lib/i18n"; // Translation helper.

type Severity = "danger" | "warning" | "info"; // Allowed alert severities.

type Alert = { // Shape of one alert row.
  id: string; // Stable unique key.
  device: string; // Human-readable device/meter label.
  deviceId: number | null; // Device id, or null for system alerts.
  message: string; // Main alert text.
  detail?: string; // Optional extra values (e.g. temperatures).
  severity: Severity; // How serious the alert is.
  time: string | null; // When the related data was recorded.
};

const SEVERITY_ORDER: Record<Severity, number> = { danger: 0, warning: 1, info: 2 }; // Sort weight (danger first).

const SEVERITY_STYLE: Record<Severity, { color: string; icon: typeof Info }> = { // Colour + icon per severity.
  danger: { color: "var(--dashboard-alert)", icon: AlertOctagon }, // Red for dangerous conditions.
  warning: { color: "var(--dashboard-status-issue)", icon: AlertTriangle }, // Amber for warnings.
  info: { color: "var(--dashboard-accent)", icon: Info }, // Blue for informational alerts.
};

function meterLabel(d: Device, t: (key: string) => string) { // Build the display name for a device.
  return d.meter_address ? `${t("Тоолуур")} ${d.meter_address}` : d.name || d.dev_eui; // Prefer meter address, then name, then EUI.
} // End meterLabel.

const inRange = (v: number | null | undefined, lo: number, hi: number) => // Helper: is a value missing or inside [lo, hi]?
  v == null || (v >= lo && v <= hi); // Missing values are not flagged.

function readingAlerts(d: Device, r: Reading | null | undefined, now: number, t: (key: string) => string): Alert[] { // Convert one reading into zero or more alerts.
  if (!r) return []; // Nothing to check without a reading.
  const out: Alert[] = []; // Collect alerts here.
  const at = (severity: Severity, id: string, message: string, detail?: string) => // Small helper to push an alert.
    out.push({
      id: `${d.id}-${id}`, // Unique key: device id + alert kind.
      device: meterLabel(d, t), // Device label.
      deviceId: d.id, // Device id.
      message, // Passed message.
      detail, // Passed detail.
      severity, // Passed severity.
      time: r.time, // Timestamp of the reading.
    }); // End out.push.

  if (r.leak_alarm) at("danger", "leak", "Ус алдагдлын дохио идэвхтэй"); // Leak alarm -> danger.
  if (r.temperature_error) at("danger", "temp-error", "Температурын алдаа бүртгэгдсэн"); // Sensor error -> danger.
  if (r.battery_undervoltage) at("warning", "battery-low", "Батарей бага хүчдэлтэй"); // Low battery -> warning.
  if (r.last_upload_failed) at("warning", "upload", "Сүүлийн илгээлт амжилтгүй"); // Failed upload -> warning.
  if (r.empty_pipe) at("warning", "empty", "Хоолой хоосон гэж мэдээлсэн"); // Empty pipe -> warning.

  if (
    r.supply_temp_c != null && // Supply temperature exists.
    r.return_temp_c != null && // Return temperature exists.
    r.supply_temp_c < r.return_temp_c // Supply colder than return (negative delta-T).
  ) {
    at(
      "warning", // Severity.
      "dt-negative", // Alert id.
      "Нийлүүлэх температур буцахаас бага байна", // Message.
      `${r.supply_temp_c}° → ${r.return_temp_c}°` // Show the values.
    ); // End at(...).
  } // End negative delta-T check.

  if (!inRange(r.supply_temp_c, -40, 150) || !inRange(r.return_temp_c, -40, 150)) { // Either temperature outside the physical range.
    at(
      "danger", // Severity.
      "temp-range", // Alert id.
      "Температурын утга хэвийн бус байна", // Message.
      `${r.supply_temp_c ?? "—"}° / ${r.return_temp_c ?? "—"}°` // Show both values.
    ); // End at(...).
  } // End temperature range check.

  if (r.battery_v != null && (r.battery_v < 2.5 || r.battery_v > 4.6)) { // Battery voltage outside the sane range.
    at("warning", "battery-range", "Батарей хүчдэл хэвийн бус байна", `${r.battery_v} V`); // Warning with the value.
  } // End battery range check.

  if (r.time && now - new Date(r.time).getTime() < -5 * 60 * 1000) { // Timestamp more than 5 minutes in the future.
    at("warning", "future", "Ирээдүйн цагтай өгөгдөл байна"); // Warning.
  } // End future timestamp check.

  return out; // Return all alerts found for this reading.
} // End readingAlerts.

export default function AlertsClient() { // Main page component.
  const { t } = useI18n(); // Translation function.
  const [devices, setDevices] = useState<Device[]>([]); // Devices from the API.
  const [status, setStatus] = useState<SystemStatus | null>(null); // System/sync status.
  const [busy, setBusy] = useState(true); // Loading flag for the refresh button.
  const [error, setError] = useState(""); // Error message, if any.
  const [hidden, setHidden] = useState<DismissedAlert[]>([]); // Alerts the user deleted.
  const [query, setQuery] = useState(""); // Search meter names and messages.
  const [severity, setSeverity] = useState<Severity | "all">("all"); // Severity filter.
  const [updatedAt, setUpdatedAt] = useState<string | null>(null); // Last successful refresh.
  const [actionKey, setActionKey] = useState<string | null>(null); // Disable actions while saving.
  const requestBusy = useRef(false); // Prevent refresh and save requests from racing.

  const load = useCallback(async () => { // Refresh the entire snapshot together.
    if (requestBusy.current) return; // Keep only one request cycle active.
    requestBusy.current = true;
    setBusy(true); // Start loading.
    try {
      const [list, sys, off] = await Promise.all([ // Fetch everything in parallel.
        getDevices(), // Includes the last-five temperature check.
        getSystemStatus(),
        getDismissedAlerts(), // Preserve deleted alerts if loading fails.
      ]); // End Promise.all.
      setDevices(list); // Store devices.
      setStatus(sys); // Store status (may be null).
      setHidden(off); // Store hidden alerts.
      setError(""); // Clear any previous error.
      setUpdatedAt(new Date().toISOString()); // Display data freshness.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); // Show the failure.
    } finally {
      setBusy(false); // Stop loading.
      requestBusy.current = false;
    }
  }, []); // No dependencies: the function is stable.

  useEffect(() => { // Load on mount and keep it fresh.
    const initial = window.setTimeout(load, 0); // Start after mounting.
    const id = setInterval(load, 30000); // Refresh every 30 seconds.
    return () => { clearTimeout(initial); clearInterval(id); }; // Clear timers on unmount.
  }, [load]); // Re-run only if `load` changes.

  const alerts = useMemo(() => { // Recompute alerts when data changes.
    const offlineHours = status?.offline_hours ?? 36; // Offline threshold (hours).
    const now = updatedAt ? new Date(updatedAt).getTime() : 0; // Stable time from the last refresh.
    const cutoff = now - offlineHours * 36e5; // Timestamp used for the offline check.
    const out: Alert[] = []; // Collected alerts.

    if (status && !status.sync_enabled) { // Sync is disabled.
      out.push({
        id: "sync-off", // Fixed id.
        device: t("Систем"), // System-level alert.
        deviceId: null, // No device.
        message: "Автомат өгөгдөл таталт зогссон байна", // Message.
        severity: "danger", // No sync -> dangerous.
        time: null, // No timestamp.
      }); // End push.
    } // End sync disabled check.
    if (status?.last_sync && !status.last_sync.ok) { // The last sync failed.
      out.push({
        id: "sync-fail", // Fixed id.
        device: t("Систем"), // System-level alert.
        deviceId: null, // No device.
        message: "Сүүлийн синк амжилтгүй болсон", // Message.
        time: status.last_sync.at ? new Date(status.last_sync.at * 1000).toISOString() : null,
        severity: "danger",
      }); // End push.
    } // End sync failure check.

    const health = syncHealth(status, now);
    if (health === "partial" || health === "late") {
      out.push({
        id: "sync-" + health, device: t("Систем"), deviceId: null,
        message: health === "late" ? "Синк хоцорсон" : "Синк дутуу",
        severity: "warning",
        time: status?.last_sync?.at ? new Date(status.last_sync.at * 1000).toISOString() : null,
      });
    }

    for (const d of devices) { // Check every device.
      const latest = d.latest; // Newest reading.
      if (!latest) { // No reading at all.
        out.push({
          id: `${d.id}-no-data`, // Unique id.
          device: meterLabel(d, t), // Device label.
          deviceId: d.id, // Device id.
          message: "Уншилтын өгөгдөл байхгүй", // Message.
          severity: "warning", // Warning.
          time: null, // No timestamp.
        }); // End push.
      } else if (!d.last_seen_at || new Date(d.last_seen_at).getTime() < cutoff) { // Device is offline.
        out.push({
          id: `${d.id}-offline`, // Unique id.
          device: meterLabel(d, t), // Device label.
          deviceId: d.id, // Device id.
          message: "Төхөөрөмж холбоогүй байна", // Message.
          detail: `${offlineHours} ${t("цагаас дээш мэдээгүй")}`, // Explain the threshold.
          severity: "warning", // Warning.
          time: d.last_seen_at, // Last seen time.
        }); // End push.
      } else if (staleReading(d, now, offlineHours)) {
        out.push({
          id: d.id + "-stale",
          device: meterLabel(d, t),
          deviceId: d.id,
          message: "Радио холбогдсон ч шинэ уншилт ирээгүй",
          severity: "warning",
          time: latest.time,
        });
      }

      out.push(...readingAlerts(d, latest, now, t)); // Add reading-level alerts.

      if (d.temperatures_stuck && latest) {
        out.push({
          id: d.id + "-stuck",
          device: meterLabel(d, t),
          deviceId: d.id,
          message: "Сүүлийн 5 уншилтын утга өөрчлөгдөөгүй байна",
          severity: "warning",
          time: latest.time,
        });
      }
    } // End device loop.

    return out.sort((a, b) => { // Sort by severity, then newest first.
      const s = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]; // Compare severity weight.
      if (s !== 0) return s; // Different severities: keep the weight order.
      return (b.time ? new Date(b.time).getTime() : 0) - (a.time ? new Date(a.time).getTime() : 0); // Same severity: newest first.
    }); // End sort.
  }, [devices, status, updatedAt, t]); // Recompute when any source changes.

  const hiddenKeys = useMemo( // Fast membership check for hidden alert ids.
    () => new Set(hidden.map((h) => h.key)), // key -> hidden.
    [hidden] // Recompute when the hidden list changes.
  ); // End hiddenKeys.

  const visible = useMemo( // Alerts the user has not deleted.
    () => alerts.filter((a) => !hiddenKeys.has(a.id)), // Drop hidden ones.
    [alerts, hiddenKeys] // Recompute when either changes.
  ); // End visible.

  const filtered = useMemo(() => { // Combine search and severity filters.
    const term = query.trim().toLocaleLowerCase();
    return visible.filter((a) =>
      (severity === "all" || a.severity === severity) &&
      `${a.device} ${t(a.message)} ${a.detail ?? ""}`.toLocaleLowerCase().includes(term)
    );
  }, [visible, query, severity, t]);

  const hide = useCallback(async (a: Alert) => { // Delete (hide) one alert.
    if (requestBusy.current) return;
    requestBusy.current = true;
    setActionKey(a.id);
    const label = a.device ? `${t(a.message)} · ${a.device}` : t(a.message); // Text shown in the hidden list.
    try {
      const item = await dismissAlert(a.id, label); // Save it on the server.
      setHidden((prev) => (prev.some((h) => h.key === item.key) ? prev : [item, ...prev])); // Add to local list.
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); // Show the failure.
    } finally {
      requestBusy.current = false;
      setActionKey(null);
    }
  }, [t]);

  const restore = useCallback(async (key: string) => { // Bring a deleted alert back.
    if (requestBusy.current) return;
    requestBusy.current = true;
    setActionKey(key);
    try {
      await restoreAlert(key); // Remove it on the server.
      setHidden((prev) => prev.filter((h) => h.key !== key)); // Remove from local list.
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e)); // Show the failure.
    } finally {
      requestBusy.current = false;
      setActionKey(null);
    }
  }, []); // Stable function.

  const counts = useMemo( // Summary counters.
    () => ({
      danger: visible.filter((a) => a.severity === "danger").length, // Count dangerous alerts.
      warning: visible.filter((a) => a.severity === "warning").length, // Count warnings.
    }),
    [visible] // Recompute when visible alerts change.
  ); // End counts.

  return ( // Page markup.
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3"> {/* Page header. */}
        <div>
          <p className="eyebrow">{t("Хяналт")}</p> {/* Small section label. */}
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{t("Мэдэгдэл")}</h1> {/* Page title. */}
          <p className="mu mt-1 text-sm">
            {t("Төхөөрөмж болон өгөгдлийн мэдэгдлийг хайх, шүүх, удирдах.")} {/* Description. */}
            {updatedAt && <span className="block mt-1 text-xs">{t("Шинэчлэгдсэн")}: {fmtTime(updatedAt)} · {t("30 секунд тутам")}</span>}
          </p>
        </div>
        <button className="btn min-h-10" onClick={load} disabled={busy || actionKey !== null}> {/* Manual refresh. */}
          <RefreshCw size={15} className={busy ? "animate-spin" : ""} /> {/* Spinner while loading. */}
          {t("Шинэчлэх")} {/* Button label. */}
        </button>
      </header>

      <div className="alert-summary grid grid-cols-3 gap-2 sm:gap-4"> {/* Summary cards. */}
        <div className="card">
          <p className="mu text-[13px]">{t("Аюултай")}</p> {/* Label. */}
          <p className="mt-2 text-3xl font-semibold" style={{ color: SEVERITY_STYLE.danger.color }}>
            {counts.danger} {/* Number of dangerous alerts. */}
          </p>
        </div>
        <div className="card">
          <p className="mu text-[13px]">{t("Анхааруулга")}</p> {/* Label. */}
          <p className="mt-2 text-3xl font-semibold" style={{ color: SEVERITY_STYLE.warning.color }}>
            {counts.warning} {/* Number of warnings. */}
          </p>
        </div>
        <div className="card">
          <p className="mu text-[13px]">{t("Нийт мэдэгдэл")}</p> {/* Label. */}
          <p className="mt-2 text-3xl font-semibold">{visible.length}</p> {/* Total visible alerts. */}
        </div>
      </div>

      {error && ( // Show an error card when loading failed.
        <div className="card" role="alert" style={{ borderColor: "var(--dashboard-alert)" }}>
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} style={{ color: "var(--dashboard-alert)" }} /> {/* Warning icon. */}
            <p className="text-sm font-semibold">{t("Мэдээлэл татахад алдаа гарлаа")}</p> {/* Error title. */}
          </div>
          <p className="mu mt-1 text-sm">{error}</p> {/* Error details. */}
        </div>
      )}

      <section className="card flex flex-col gap-3 md:flex-row md:items-end" aria-label={t("Мэдэгдэл шүүх")}>
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="alert-filter-label">{t("Хайх")}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Тоолуур, мэдэгдэл...")}
            className="alert-input"
          />
        </label>
        <label className="flex flex-col gap-1.5 md:w-44">
          <span className="alert-filter-label">{t("Түвшин")}</span>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as Severity | "all")}
            className="alert-input"
          >
            <option value="all">{t("Бүгд")}</option>
            <option value="danger">{t("Аюултай")}</option>
            <option value="warning">{t("Анхааруулга")}</option>
            <option value="info">{t("Мэдээлэл")}</option>
          </select>
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn"
            disabled={!query && severity === "all"}
            onClick={() => { setQuery(""); setSeverity("all"); }}
          >
            {t("Цэвэрлэх")}
          </button>
          <p className="mu text-xs tabular-nums" role="status">
            {filtered.length} / {visible.length}
          </p>
        </div>
      </section>

      {busy && !updatedAt && <p role="status" className="mu py-8 text-center">{t("Ачаалж байна...")}</p>}

      {!error && !busy && !filtered.length && ( // Empty state.
        <div className="card flex flex-col items-center gap-2 py-12 text-center">
          <BellOff size={28} className="text-[var(--muted-foreground)]" /> {/* No-alerts icon. */}
          <p className="font-semibold">{t("Мэдэгдэл байхгүй")}</p> {/* Title. */}
          <p className="mu text-sm">
            {t(visible.length ? "Хайлтад тохирох мэдэгдэл олдсонгүй." : "Идэвхтэй жагсаалтад мэдэгдэл алга.")} {/* Hidden alerts do not imply healthy devices. */}
          </p>
        </div>
      )}

      <ul className="flex flex-col gap-2"> {/* Alert list. */}
        {filtered.map((a) => { // Render filtered alerts.
          const style = SEVERITY_STYLE[a.severity]; // Colour + icon for this severity.
          const Icon = style.icon; // Icon component.
          return (
            <li
              key={a.id} // Stable React key.
              className="card flex items-start gap-3 [overflow-wrap:anywhere]" // Card layout.
              style={
                {
                  borderColor: `color-mix(in srgb, ${style.color} 45%, transparent)`, // Tinted border.
                  borderInlineStartWidth: 4, // Thick left accent.
                  borderInlineStartColor: style.color, // Accent colour.
                  "--toast": style.color, // Expose the colour to CSS if needed.
                } as CSSProperties
              }
            >
              <Icon size={20} className="mt-0.5 shrink-0" style={{ color: style.color }} /> {/* Severity icon. */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-sm font-semibold">{t(a.message)}</p> {/* Alert message. */}
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-semibold" // Severity badge.
                    style={{ background: `color-mix(in srgb, ${style.color} 14%, transparent)`, color: style.color }} // Badge colours.
                  >
                    {t(a.severity === "danger" ? "Аюултай" : a.severity === "warning" ? "Анхааруулга" : "Мэдээлэл")} {/* Badge label. */}
                  </span>
                </div>
                {a.detail && <p className="mu mt-0.5 text-[13px]">{a.detail}</p>} {/* Optional details. */}
                <div className="mu mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                  <span className="inline-flex items-center gap-1">
                    <Cpu size={12} /> {a.device} {/* Device label. */}
                  </span>
                  {a.time && ( // Show the time only when present.
                    <span className="inline-flex items-center gap-1">
                      <Clock3 size={12} /> {fmtTime(a.time)} {/* Formatted timestamp. */}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button" // Plain button.
                className="alert-icon-button" // Small icon button.
                title={t("Нуух")} // Tooltip.
                aria-label={t("Нуух") + " · " + a.device + " · " + t(a.message)} // Accessibility label.
                onClick={() => hide(a)} // Hide this alert.
                disabled={busy || actionKey !== null}
              >
                <EyeOff size={16} /> {/* Delete icon. */}
              </button>
            </li>
          ); // End list item.
        })}
      </ul>

      {hidden.length > 0 && ( // Only show the deleted list when something was deleted.
        <details className="mt-2 flex flex-col gap-2"> {/* Collapsible deleted alerts. */}
          <summary className="cursor-pointer py-3 text-sm font-semibold">{t("Нуусан мэдэгдэл")} ({hidden.length})</summary>
          <ul className="flex flex-col gap-2"> {/* Deleted alert list. */}
            {hidden.map((h) => ( // Render every deleted alert.
              <li key={h.key} className="card flex items-center gap-3 opacity-70"> {/* Dimmed card. */}
                <BellOff size={16} className="shrink-0" /> {/* Muted icon. */}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">{h.label || h.key}</p> {/* Saved label. */}
                  <p className="mu text-[12px]">{fmtTime(h.created_at)}</p> {/* When it was deleted. */}
                </div>
                <button
                  type="button" // Plain button.
                  className="btn min-h-8 shrink-0 px-2 text-[12px]" // Small button.
                  title={t("Сэргээх")} // Tooltip.
                  onClick={() => restore(h.key)} // Un-hide it.
                  disabled={busy || actionKey !== null}
                >
                  <RotateCcw size={13} /> {t("Сэргээх")} {/* Restore label. */}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  ); // End markup.
} // End AlertsClient.
