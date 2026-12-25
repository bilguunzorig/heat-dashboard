const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api"; // Backend base URL (from .env or localhost).

export type Reading = { // One meter reading.
  id: number; // Database id.
  time: string; // When ChirpStack received it (ISO string).
  device_time: string | null; // Meter's own clock time.
  seq: number | null; // Meter's message number (goes up each report).
  working_hours: number | null;
  accumulated_heat_kwh: number | null; // Total heat used, kWh.
  accumulated_flow_m3: number | null; // Total water used, m³.
  supply_temp_c: number | null; // Water going in, °C.
  return_temp_c: number | null; // Water coming back, °C.
  instantaneous_flow_m3h: number | null; // Current flow, m³/h.
  power_kw: number | null; // Current power, kW.
  battery_v: number | null; // Battery voltage (~3.6 V good).
  rssi: number | null; // Signal strength, dBm.
  snr: number | null; // Signal quality, dB.
  empty_pipe: boolean; // Alarm: pipe has no water.
  leak_alarm: boolean; // Alarm: water leak.
  temperature_error: boolean; // Alarm: temperature sensor fault.
  battery_undervoltage: boolean; // Alarm: battery too low.
  last_upload_failed: boolean; // Flag: last send failed.
};

export type Device = { // One physical meter/radio device.
  id: number; // Database id.
  dev_eui: string; // Unique radio id (e.g. 0000000000000001).
  name: string; // Display name.
  meter_address: string; // Physical meter serial (e.g. 00005214).
  application: string; // ChirpStack application name.
  device_profile: string; // ChirpStack profile name.
  last_seen_at: string | null; // Last time any data arrived.
  latitude: number | null;
  longitude: number | null;
  temperatures_stuck: boolean;
  latest: Reading | null; // Newest reading, if any.
};

export type CurrentUser = { // The logged-in user.
  is_staff: boolean; // Admin/staff?
  email: string; // Email.
  username: string; // Username.
};

export type SystemStatus = { // Operational snapshot.
  devices: number; // Device count.
  readings: number; // Reading count.
  last_reading_at: string | null; // Newest reading time.
  last_sync: SyncResult | null; // Result of the last ChirpStack pull.
  sync_enabled: boolean; // Auto-pull on?
  sync_interval: number; // Seconds between pulls (300).
  offline_hours: number; // When a device counts as offline (36).
};

export type AdminUser = { // A user row on the Users page.
  id: number; // Database id.
  email: string; // Email.
  username: string; // Username.
  is_staff: boolean; // Admin/staff?
  is_active: boolean; // Can log in?
  date_joined: string; // When the account was created.
  last_login: string | null; // Last login time.
};

const ACCESS_KEY = "heat_access"; // localStorage key for the access token.
const REFRESH_KEY = "heat_refresh"; // localStorage key for the refresh token.

export function getToken(): string | null { // Read the access token.
  try { // localStorage can throw in some browsers.
    return localStorage.getItem(ACCESS_KEY); // Return the token or null.
  } catch { // Storage blocked.
    return null; // Treat as logged out.
  }
}

export function logout() { // Clear both tokens.
  try { // Storage can throw.
    localStorage.removeItem(ACCESS_KEY); // Remove access token.
    localStorage.removeItem(REFRESH_KEY); // Remove refresh token.
  } catch {} // Ignore errors.
}

export async function login(username: string, password: string) { // Log in with email/username + password.
  const r = await fetch(`${API}/auth/login/`, { // POST to the login endpoint.
    method: "POST", // Create a session/token pair.
    headers: { "Content-Type": "application/json" }, // Send JSON.
    body: JSON.stringify({ username, password }), // Credentials (email is swapped to username on the backend).
  });
  if (r.status >= 500) throw new Error("Backend-тэй холбогдож чадсангүй");
  if (!r.ok) throw new Error("Нэр эсвэл нууц үг буруу байна"); // "Wrong name or password."
  const d = await r.json(); // Read the token pair.
  localStorage.setItem(ACCESS_KEY, d.access); // Save the access token.
  localStorage.setItem(REFRESH_KEY, d.refresh); // Save the refresh token.
}

export async function register(email: string, password: string) { // Public sign-up.
  const r = await fetch(`${API}/auth/register/`, { // POST to register.
    method: "POST", // Create the account.
    headers: { "Content-Type": "application/json" }, // Send JSON.
    body: JSON.stringify({ email, password }), // Email + password.
  });
  const data = await r.json().catch(() => null); // Read the response, tolerate non-JSON.
  if (!r.ok) { // Sign-up failed.
    const message = // Pick the most useful error text...
      data?.email?.[0] ?? // Email error ("already registered").
      data?.password?.[0] ?? // Password error ("too weak").
      data?.detail ?? // Generic detail.
      "Бүртгэл үүсгэж чадсангүй."; // Fallback: "Could not create account."
    throw new Error(typeof message === "string" ? message : "Бүртгэл үүсгэж чадсангүй."); // Throw a readable error.
  }
  if (typeof data?.access !== "string" || typeof data?.refresh !== "string") { // Server didn't return tokens.
    throw new Error("Серверээс нэвтрэх мэдээлэл ирсэнгүй."); // "No login data from server."
  }
  localStorage.setItem(ACCESS_KEY, data.access); // Save the access token.
  localStorage.setItem(REFRESH_KEY, data.refresh); // Save the refresh token.
}

// Concurrent widgets share one refresh. Never replay a request under a new login.
let renewal: { refresh: string; pending: Promise<string> } | undefined;

function expired(refresh: string | null): never {
  if (localStorage.getItem(REFRESH_KEY) === refresh) {
    logout();
    window.location.replace(new URL("/login", window.location.origin).href);
  }
  throw new Error("Нэвтрэх шаардлагатай");
}

async function renew(refresh: string): Promise<string> {
  const response = await fetch(API + "/auth/refresh/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if ([400, 401, 403].includes(response.status)) expired(refresh);
  if (!response.ok) throw new Error("API " + response.status);
  const data = await response.json();
  if (typeof data.access !== "string" || localStorage.getItem(REFRESH_KEY) !== refresh) {
    throw new Error("Нэвтрэх шаардлагатай");
  }
  localStorage.setItem(ACCESS_KEY, data.access);
  return data.access;
}

async function authorized(path: string, init: RequestInit = {}) {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", "Bearer " + token);
    return fetch(API + path, { ...init, headers });
  };
  const original = getToken();
  const refresh = localStorage.getItem(REFRESH_KEY);
  const response = await send(original);
  if (response.status !== 401) return response;
  if (!refresh || localStorage.getItem(REFRESH_KEY) !== refresh) return expired(refresh);
  let token = getToken();
  if (token === original || !token) {
    if (renewal?.refresh !== refresh) {
      const pending = renew(refresh).finally(() => {
        if (renewal?.pending === pending) renewal = undefined;
      });
      renewal = { refresh, pending };
    }
    token = await renewal.pending;
  }
  if (localStorage.getItem(REFRESH_KEY) !== refresh) return expired(refresh);
  const retry = await send(token);
  if (retry.status === 401) return expired(refresh);
  return retry;
}

async function authGet(path: string, signal?: AbortSignal) {
  const r = await authorized(path, { cache: "no-store", signal });
  if (!r.ok) throw new Error("API " + r.status);
  return r.json();
}

export async function getDevices(): Promise<Device[]> { // GET /devices/
  const data = await authGet("/devices/"); // Fetch the list.
  return Array.isArray(data) ? data : data.results ?? []; // Support both plain and paginated responses.
}

export async function getCurrentUser(): Promise<CurrentUser> { // GET /auth/me/
  return authGet("/auth/me/"); // The logged-in user.
}

export type GatewaySample = { // One recent signal sample from a gateway.
  time: string; // Sample time.
  device_id: number; // Which meter was heard.
  rssi: number | null; // Signal strength, dBm.
  snr: number | null; // Signal quality, dB.
  supply: number | null; // Supply temp at that time.
  return_temp: number | null; // Return temp at that time.
};

export type Gateway = { // One radio gateway/receiver.
  name: string; // Saved name (may be empty).
  gateway_eui: string; // Gateway id.
  latitude: number | null; // GPS latitude.
  longitude: number | null; // GPS longitude.
  last_seen_at: string | null; // Last time it heard a meter.
  status: "active" | "inactive" | "unknown"; // Current state.
  meter_count: number; // How many meters it hears.
  uplinks: number; // How many messages it received.
  samples: GatewaySample[]; // Recent samples.
};

export async function getGateways(deviceId?: number): Promise<Gateway[]> { // GET /gateways/
  return authGet(deviceId === undefined ? "/gateways/" : `/gateways/?device_id=${deviceId}`); // All, or filtered by meter.
}

export async function getReadings(id: number, signal?: AbortSignal): Promise<Reading[]> {
  return authGet("/devices/" + id + "/readings/", signal);
}

export type SyncResult = { // Summary of one ChirpStack pull.
  ok: boolean;
  partial?: boolean;
  at?: number;
  devices: number; // How many devices were synced.
  processed: number; // How many events were seen.
  counts: Record<string, number>; // saved/duplicate/error breakdown.
  error?: string; // Error text when ok is false.
};

export async function syncTelemetry(devEui?: string): Promise<SyncResult> { // POST /sync/ (manual pull).
  const r = await authorized("/sync/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(devEui ? { dev_eui: devEui } : {}),
  });
  const data = await r.json().catch(() => ({})); // Read the result, tolerate bad JSON.
  if (!r.ok) throw new Error(data.error ?? data.detail ?? `API ${r.status}`); // Surface the reason.
  return data as SyncResult; // Typed result.
}

export async function getSystemStatus(): Promise<SystemStatus> { // GET /status/
  return authGet("/status/"); // System snapshot.
}

async function authSend(path: string, method: "POST" | "PATCH" | "DELETE", body: unknown) { // POST/PATCH/DELETE helper with token.
  const r = await authorized(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({})); // Read response.
  if (!r.ok) { // Request failed.
    const message = data?.email?.[0] ?? data?.password?.[0] ?? data?.detail ?? `API ${r.status}`; // Best error text.
    throw new Error(typeof message === "string" ? message : `API ${r.status}`); // Throw readable error.
  }
  return data; // Parsed response.
}

export async function getAdminUsers(): Promise<AdminUser[]> { // GET /users/ (staff only).
  const data = await authGet("/users/"); // Fetch users.
  return Array.isArray(data) ? data : data.results ?? []; // Support both response shapes.
}

export async function createAdminUser( // POST /users/ (staff only).
  email: string, // New user's email.
  password: string, // Initial password.
  isStaff: boolean // Should they be staff?
): Promise<AdminUser> {
  return authSend("/users/", "POST", { email, password, is_staff: isStaff }); // Create + return the user.
}

export async function updateAdminUser( // PATCH /users/{id}/ (staff only).
  id: number, // Which user.
  changes: Partial<Pick<AdminUser, "is_staff" | "is_active">> // Only these two fields can change.
): Promise<AdminUser> {
  return authSend(`/users/${id}/`, "PATCH", changes); // Apply + return the user.
}

export async function deleteAdminUser(id: number): Promise<void> { // DELETE /users/{id}/ (staff only).
  await authSend(`/users/${id}/`, "DELETE", {}); // Remove the account.
}

export type DismissedAlert = { // An alert the user deleted on /alerts.
  key: string; // Stable alert id.
  label: string; // Text shown in the "deleted" list.
  created_at: string; // When it was deleted.
};

export async function getDismissedAlerts(): Promise<DismissedAlert[]> { // GET /alerts/dismissed/
  const data = await authGet("/alerts/dismissed/"); // Fetch hidden alerts.
  return Array.isArray(data) ? data : data.results ?? []; // Support both response shapes.
}

export async function dismissAlert(key: string, label: string): Promise<DismissedAlert> { // POST /alerts/dismissed/
  return authSend("/alerts/dismissed/", "POST", { key, label }); // Save it as hidden.
}

export async function restoreAlert(key: string): Promise<void> { // DELETE /alerts/dismissed/{key}/
  await authSend(`/alerts/dismissed/${encodeURIComponent(key)}/`, "DELETE", {}); // Un-hide it.
}

// Reuse one formatter for long histories and charts.
const ubTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ulaanbaatar", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});
export function fmtTime(iso: string | null | undefined) { // Format an ISO timestamp.
  if (!iso) return "—"; // Missing value -> dash.
  const time = Date.parse(iso);
  return Number.isFinite(time) ? ubTime.format(time) : "—";
}

export function val(v: number | null | undefined) { // Display helper for numbers.
  return v === null || v === undefined ? "—" : v; // Missing -> dash, else the value.
}
export async function uploadJson(file: File) { // POST /ingest/upload/ (staff only).
  const form = new FormData();
  form.append("file", file);
  const r = await authorized("/ingest/upload/", { method: "POST", body: form });
  const d = await r.json().catch(() => ({})); // Read the summary.
  if (!r.ok) throw new Error(d.detail ?? `API ${r.status}`); // Surface the error.
  return d as { total: number; counts: Record<string, number> }; // {total, counts}.
}
