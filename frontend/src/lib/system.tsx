"use client";

import { createContext, useContext } from "react";
import type { CurrentUser, Device, SystemStatus } from "./api";

export const SystemContext = createContext<{
  user: CurrentUser;
  status: SystemStatus | null;
  checkedAt: number;
} | null>(null);

export function useSystem() {
  const context = useContext(SystemContext);
  if (!context) throw new Error("Missing app layout");
  return context;
}

export function matchesMeter(device: Device, search: string) {
  const fields = [device.name, device.meter_address, device.dev_eui, device.application]
    .join(" ").toLowerCase();
  return search.trim().toLowerCase().split(/\s+/).every((word) => fields.includes(word));
}

export function staleReading(device: Device, now: number, hours: number) {
  const timestamp = device.latest && Date.parse(device.latest.time);
  return timestamp != null && (!Number.isFinite(timestamp) || now - timestamp > hours * 36e5);
}

export function meterStatus(device: Device, now: number, hours: number) {
  if (!device.last_seen_at || now - Date.parse(device.last_seen_at) > hours * 36e5) return "offline";
  const row = device.latest;
  if (!row || staleReading(device, now, hours) || Date.parse(row.time) > now + 300000) return "issue";
  return row.leak_alarm || row.temperature_error || row.battery_undervoltage ||
    row.empty_pipe || row.last_upload_failed ? "issue" : "ok";
}

export function syncHealth(status: SystemStatus | null, now: number) {
  if (!status) return "unknown";
  if (!status.sync_enabled) return "off";
  const sync = status.last_sync;
  if (!sync) return "waiting";
  if (!sync.ok) return "failed";
  if (sync.at && now - sync.at * 1000 > Math.max(status.sync_interval * 3, 300) * 1000) return "late";
  return sync.partial ? "partial" : "active";
}
