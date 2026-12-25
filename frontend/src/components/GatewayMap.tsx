"use client"; // Client component: uses browser fetch, effects and the OSM map.

import dynamic from "next/dynamic"; // Lazy-load the Leaflet map only in the browser.
import { useEffect, useMemo, useState, type CSSProperties } from "react"; // React hooks + CSS typing.
import { Clock3, ExternalLink, MapPinOff, RadioTower, RotateCw, Signal, Waves } from "lucide-react"; // Icons for the card.

import { fmtTime, getGateways, type Gateway } from "@/lib/api"; // API helpers and the Gateway type.
import { useI18n } from "@/lib/i18n"; // Translation helper.
import "./gateway-map.css"; // Styles for this panel (includes the OSM map styling).

const StreetMap = dynamic(() => import("./GatewayStreetMap"), { ssr: false }); // Load Leaflet-based map client-side only.

const COLORS = ["#7454fa", "#029bb1", "#ed7650", "#c452b1", "#39986a", "#457eda"]; // Colours assigned to gateways.

export default function GatewayMap({ refreshKey = 0 }: { refreshKey?: number }) { // Panel component; `refreshKey` bumps to refetch.
  const { t } = useI18n(); // Translation function.
  const [gateways, setGateways] = useState<Gateway[]>([]); // Gateways loaded from the API.
  const [revision, setRevision] = useState(0);
  const [completed, setCompleted] = useState("");
  const [error, setError] = useState("");
  const request = refreshKey + "-" + revision;
  const busy = completed !== request;

  useEffect(() => {
    let current = true;
    getGateways()
      .then((rows) => {
        if (!current) return;
        setGateways(rows);
        setError("");
      })
      .catch((e) => { if (current) setError(String(e)); })
      .finally(() => { if (current) setCompleted(request); });
    return () => { current = false; };
  }, [request]);

  const pinned = useMemo( // Gateways that actually have coordinates.
    () => gateways.filter((g) => g.latitude != null && g.longitude != null), // Keep rows with lat/lng.
    [gateways] // Recompute when the list changes.
  ); // End pinned.

  const pins = useMemo( // Convert gateways to map pins.
    () =>
      pinned.map((g) => ({
        name: g.name, // Pin title.
        gateway_eui: g.gateway_eui, // Gateway EUI.
        status: g.status, // active/inactive/unknown.
        last_seen_at: g.last_seen_at, // Last seen time.
        coordinates: [g.latitude as number, g.longitude as number] as [number, number], // Leaflet [lat, lng].
        color: COLORS[gateways.indexOf(g) % COLORS.length], // Rotate through the palette.
      })),
    [pinned, gateways]
  ); // End pins.

  return ( // Panel markup.
    <section className="gw-panel" id="gateway-map" aria-labelledby="gw-title"> {/* Root panel + anchor id. */}
      <div className="gw-top">
        <div className="gw-heading">
          <RadioTower size={18} aria-hidden="true" /> {/* Tower icon. */}
          <h2 id="gw-title">{t("Гейтвэйнууд")}</h2> {/* Panel title. */}
        </div>
        <button type="button" className="btn" onClick={() => setRevision((n) => n + 1)} disabled={busy} aria-label={t("Шинэчлэх")}> {/* Refresh button. */}
          <RotateCw size={15} className={busy ? "animate-spin" : ""} aria-hidden="true" /> {/* Spinner while loading. */}
          {t("Шинэчлэх")} {/* Button label. */}
        </button>
      </div>

      <p className="gw-total">
        {gateways.length} {t("гейтвэй")} · {pinned.length} {t("GPS-тэй")} {/* Counts: total and located. */}
      </p>

      {error && ( // Show an error line if loading failed.
        <p className="gw-error">
          {t("Гейтвэй мэдээлэл авахад алдаа гарлаа")}: {error} {/* Error text. */}
        </p>
      )}

      <div className="gw-body"> {/* Two-column layout: cards + map. */}
        <div className="gw-data">
          <div className="gw-cards"> {/* Gateway cards. */}
            {gateways.map((g, i) => { // One card per gateway.
              const located = g.latitude != null && g.longitude != null; // Has coordinates?
              const last = g.samples?.[0]; // The API orders samples newest first.
              return (
                <article
                  key={g.gateway_eui} // Stable key.
                  className="gw-card" // Card styling.
                  style={{ "--trace": COLORS[i % COLORS.length] } as CSSProperties} // Per-card accent colour.
                >
                  <div className="gw-card-head">
                    <strong>{g.name || g.gateway_eui}</strong> {/* Name or EUI. */}
                    <span className="gw-status" data-online={g.status === "active"}> {/* Status pill. */}
                      {t(
                        g.status === "active"
                          ? "Идэвхтэй"
                          : g.status === "inactive"
                            ? "Идэвхгүй"
                            : "Тодорхойгүй"
                      )} {/* Translated status. */}
                    </span>
                  </div>
                  <p className="gw-eui">{g.gateway_eui}</p> {/* Gateway EUI. */}
                  <dl>
                    <div>
                      <dt><Signal size={14} aria-hidden="true" />RSSI</dt> {/* RSSI label. */}
                      <dd>{last?.rssi != null ? `${last.rssi} dBm` : "—"}</dd> {/* RSSI value. */}
                    </div>
                    <div>
                      <dt><Waves size={14} aria-hidden="true" />SNR</dt> {/* SNR label. */}
                      <dd>{last?.snr != null ? `${last.snr} dB` : "—"}</dd> {/* SNR value. */}
                    </div>
                    <div>
                      <dt>{t("Тоолуур")}</dt> {/* Meter count label. */}
                      <dd>{g.meter_count}</dd> {/* Number of meters. */}
                    </div>
                    <div>
                      <dt>{t("Uplink")}</dt> {/* Uplink count label. */}
                      <dd>{g.uplinks}</dd> {/* Number of uplinks. */}
                    </div>
                  </dl>
                  <div className="gw-location">
                    <span>
                      <Clock3 size={14} aria-hidden="true" />
                      {fmtTime(g.last_seen_at)} {/* Last seen time. */}
                    </span>
                    {located ? ( // If we have coordinates, link to OSM.
                      <a
                        href={`https://www.openstreetmap.org/?mlat=${g.latitude}&mlon=${g.longitude}#map=16/${g.latitude}/${g.longitude}`} // OSM link.
                        target="_blank" // Open in a new tab.
                        rel="noopener noreferrer" // Security.
                      >
                        {t("Байршил")} <ExternalLink size={13} aria-hidden="true" /> {/* Link label. */}
                      </a>
                    ) : ( // Otherwise show a "no GPS" note.
                      <span>
                        <MapPinOff size={14} aria-hidden="true" />
                        {t("GPS байршил алга")} {/* Note. */}
                      </span>
                    )}
                  </div>
                </article>
              ); // End card.
            })}
            {!busy && !gateways.length && ( // Empty state.
              <p className="gw-empty">{t("Гейтвэй бүртгэгдээгүй байна")}</p> // Message.
            )}
          </div>
        </div>

        <StreetMap pins={pins} focus={null} /> {/* The real OSM map. */}
      </div>
    </section>
  ); // End markup.
} // End GatewayMap.
