import { useEffect, useRef, useState } from "react"; // React hooks: refs for Leaflet, state for tile errors.
import L from "leaflet"; // Leaflet map library.
import "leaflet/dist/leaflet.css"; // Leaflet's required CSS.
import { Crosshair } from "lucide-react"; // "Fit all pins" icon.
import { useI18n } from "@/lib/i18n"; // Translation helper.
import { fmtTime, type Gateway } from "@/lib/api"; // Time formatter + Gateway type.

type Pin = Pick<Gateway, "name" | "gateway_eui" | "status" | "last_seen_at"> & { // A map pin: gateway fields...
  coordinates: [number, number]; // ...plus [lat, lng].
  color: string; // Marker colour.
};

function fit(map: L.Map, pins: Pin[]) { // Zoom the map to show all pins.
  if (!pins.length) { // No pins?
    map.setView([47, 103], 5); // Show all of Mongolia.
    return; // Done.
  }
  map.fitBounds(pins.map((pin) => pin.coordinates), { // Fit all pin coordinates.
    paddingTopLeft: [44, 84], paddingBottomRight: [50, 42], maxZoom: 16, // Keep space for UI, don't zoom too far.
  });
}

export default function GatewayStreetMap({ pins, focus }: { // The Leaflet map component.
  pins: Pin[]; // Pins to draw.
  focus: { eui: string } | null; // A gateway to jump to, if any.
}) {
  const { t } = useI18n(); // Translation function.
  const container = useRef<HTMLDivElement>(null); // The div Leaflet draws into.
  const instance = useRef<L.Map | null>(null); // The Leaflet map object.
  const previousSelection = useRef(""); // Serialised pin ids from last render (detect changes).
  const lastFocus = useRef(focus); // Previous focus value (avoid re-jumping).
  const [tilesFailed, setTilesFailed] = useState(false); // Did OSM tiles fail to load?

  useEffect(() => { // Create the map once.
    const el = container.current; // The container div.
    if (!el) return; // Not mounted yet.
    const map = L.map(el, { scrollWheelZoom: false, zoomControl: false, minZoom: 2, maxZoom: 19 }); // Create the map (no scroll zoom; keeps page scrolling).
    instance.current = map; // Store it.
    L.control.zoom({ position: "bottomright" }).addTo(map); // Add zoom buttons.
    L.control.scale({ imperial: false }).addTo(map); // Add a metric scale bar.
    map.attributionControl.setPrefix(false); // Hide the Leaflet prefix; keep OSM credit.
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { // OpenStreetMap tiles.
      maxZoom: 19, // Deepest zoom.
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', // Required credit.
    });
    tiles.on("tileerror", () => setTilesFailed(true)); // A tile failed to load.
    tiles.on("tileload", () => setTilesFailed(false)); // A tile loaded (clear the error).
    tiles.addTo(map); // Attach tiles.
    const observer = new ResizeObserver(() => map.invalidateSize()); // Watch container size...
    observer.observe(el); // ...so the map redraws when the layout changes.
    return () => { // Cleanup on unmount.
      observer.disconnect(); // Stop watching size.
      map.remove(); // Destroy the map.
      instance.current = null; // Forget it.
      previousSelection.current = ""; // Reset change detection.
    };
  }, []); // Run once.

  useEffect(() => { // Draw/refresh the markers.
    const map = instance.current; // The map instance.
    if (!map) return; // Not ready.
    const group = L.layerGroup().addTo(map); // Fresh layer group for this render.
    const selection = JSON.stringify(pins.map((pin) => pin.gateway_eui)); // Fingerprint of visible pins.
    if (selection !== previousSelection.current) { // Pin set changed.
      fit(map, pins); // Re-fit the view.
      previousSelection.current = selection; // Remember it.
    }
    for (const pin of pins) { // One marker per gateway.
      const label = pin.name || pin.gateway_eui; // Show name, else EUI.
      const icon = document.createElement("span"); // Custom marker element.
      icon.className = "gw-drop"; // CSS class for the pin shape.
      icon.style.setProperty("--pin", pin.color); // Per-gateway colour.
      icon.dataset.active = String(pin.status === "active"); // Used for active/inactive styling.
      const marker = L.marker(pin.coordinates, { // Create the marker.
        title: label, riseOnHover: true, // Tooltip + hover lift.
        icon: L.divIcon({ html: icon, className: "gw-marker", iconSize: [40, 48], iconAnchor: [20, 47], popupAnchor: [0, -41] }), // Custom HTML icon.
      }).addTo(group); // Add to the layer group.
      marker.getElement()?.setAttribute("aria-label", label); // Accessibility label.
      if (pins.length === 1) { // Only one gateway?
        const tag = document.createElement("span"); // Permanent label.
        tag.textContent = pin.name || "GW · " + pin.gateway_eui.slice(-6).toUpperCase(); // Name or last 6 chars of EUI.
        marker.bindTooltip(tag, { // Show the label always.
          permanent: true, direction: "top", offset: [0, -50], className: "gw-tag", opacity: 1, // Above the pin.
        });
      }
      const info = document.createElement("div"); // Popup content.
      info.className = "gw-popup"; // Popup styling.
      const title = document.createElement("b"); // Bold title.
      title.textContent = label; // Gateway name/EUI.
      const time = document.createElement("span"); // Last-seen line.
      time.textContent = fmtTime(pin.last_seen_at); // Formatted time.
      const link = document.createElement("a"); // "Open in Google Maps" link.
      link.textContent = pin.coordinates.join(", ") + " ↗"; // Show coordinates.
      link.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(pin.coordinates.join(",")); // Maps URL.
      link.target = "_blank"; // New tab.
      link.rel = "noopener noreferrer"; // Safe new tab.
      info.append(title, time, link); // Build the popup.
      marker.bindPopup(info); // Attach it.
      marker.on("popupopen", () => marker.closeTooltip()); // Hide the permanent tag while popup is open.
      marker.on("popupclose", () => { if (marker.getTooltip()) marker.openTooltip(); }); // Show it again after closing.
      if (focus && focus !== lastFocus.current && pin.gateway_eui === focus.eui) { // A new "focus this gateway" request.
        map.setView(pin.coordinates, 17, { animate: false }); // Jump to it.
        marker.openPopup(); // Open its popup.
      }
    }
    lastFocus.current = focus; // Remember the focus value.
    return () => { group.remove(); }; // Remove markers before the next render.
  }, [pins, focus]); // Re-run when pins or focus change.

  return ( // Map markup.
    <div className="gw-map">
      {/* Map wrapper. */}
      <div className="gw-canvas" role="region" aria-label={t("Гейтвэйнуудын зураг")} ref={container} />
      {/* Leaflet draws inside this div. */}
      <button
        type="button"
        className="gw-fit"
        onClick={() => instance.current && fit(instance.current, pins)}
        title={t("Бүх цэгийг харуулах")}
        aria-label={t("Бүх цэгийг харуулах")}
      >
        {/* "Fit all pins" button. */}
        <Crosshair size={18} />
        {/* Icon. */}
      </button>
      {(!pins.length || tilesFailed) && (
        // Show a notice if there are no pins or the OSM tiles failed.
        <span className="gw-notice">
          {t(!pins.length ? "Сонгосон гейтвэйн GPS байршил алга" : "Газрын зураг ачаалсангүй")}
          {/* "No GPS for this gateway" / "Map unavailable". */}
        </span>
      )}
    </div>
  );
}
