"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { geoGraticule, geoOrthographic, geoPath } from "d3-geo";
import { Globe2, Map as MapIcon } from "lucide-react";
import geometry from "@/lib/globeGeometry.json";
import countryBorders from "@/lib/countryBorders.json";
import { useI18n } from "@/lib/i18n";
import MongoliaMap from "./MongoliaMap";

// Natural Earth 1:110m land and country outlines (public domain);
// Mongolia from Bilgee/mongolia-geojson. Rings are bundled locally.
const land = { type: "MultiPolygon" as const, coordinates: geometry.land };
const country = { type: "Polygon" as const, coordinates: [geometry.mongolia] };
const borders = {
  type: "MultiLineString" as const,
  coordinates: countryBorders as number[][][],
};
const grid = geoGraticule().step([30, 30]).precision(6)();
const home = 103;
const homeLatitude = 48;
const views = { world: 94, mongolia: 494 } as const;
type EarthView = keyof typeof views;

const projection = (longitude: number, latitude: number, view: EarthView) => geoOrthographic()
  .translate([160, 107]).scale(views[view]).rotate([-longitude, -latitude]).precision(0.65);

export default function MongoliaEarth({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const angle = useRef(home);
  const latitude = useRef(homeLatitude);
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const moved = useRef(false);
  const [detail, setDetail] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [reduced, setReduced] = useState(false);
  const view: EarthView = zoomed ? "mongolia" : "world";

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const paint = useCallback(() => {
    const node = svg.current;
    if (!node) return;
    const path = geoPath(projection(angle.current, latitude.current, view));
    const draw = (name: string, shape: Parameters<typeof path>[0]) => {
      node.querySelector<SVGPathElement>(`[data-earth-layer="${name}"]`)
        ?.setAttribute("d", path(shape) ?? "");
    };
    draw("land", land);
    draw("borders", borders);
    draw("grid", grid);
    draw("country", country);
  }, [view]);

  useEffect(() => {
    const node = svg.current;
    if (!node || detail) return;
    paint();
    if (reduced) return;
    let frame = 0;
    let previous = 0;
    let visible = false;
    const tick = (time: number) => {
      if (!previous) previous = time;
      const delta = time - previous;
      if (delta >= 1000 / 24) {
        if (!drag.current && !zoomed) {
          angle.current = (angle.current + Math.min(delta, 100) * 0.004) % 360;
          paint();
        }
        previous = time;
      }
      frame = requestAnimationFrame(tick);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      previous = 0;
      if (visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    observer.observe(node);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [detail, reduced, zoomed, paint]);

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY };
    moved.current = false;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events and older browsers can reject capture; dragging still works.
    }
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.hypot(event.clientX - drag.current.startX, event.clientY - drag.current.startY) > 4) moved.current = true;
    drag.current.x = event.clientX;
    drag.current.y = event.clientY;
    const sensitivity = zoomed ? views.world / views.mongolia : 1;
    angle.current = ((angle.current - dx * 0.35 * sensitivity) % 360 + 360) % 360;
    latitude.current = Math.max(-78, Math.min(78, latitude.current + dy * 0.24 * sensitivity));
    paint();
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    const node = svg.current;
    const matrix = node?.getScreenCTM();
    const countryNode = node?.querySelector<SVGPathElement>(`[data-earth-layer="country"]`);
    if (!node || !matrix || !countryNode) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const onMongolia = countryNode.isPointInFill(point);
    if (onMongolia || zoomed) {
      if (onMongolia) {
        angle.current = home;
        latitude.current = homeLatitude;
      }
      setZoomed(!zoomed);
    }
  };
  const reset = () => {
    angle.current = home;
    latitude.current = homeLatitude;
    paint();
  };

  const toggleLabel = t(detail ? "Дэлхийн бөмбөрцөг" : "Аймгийн хил харах");
  const initial = geoPath(projection(home, homeLatitude, view));
  const initialPath = (shape: Parameters<typeof initial>[0]) => initial(shape) ?? "";
  const radius = views[view];
  return (
    <div className={`earth-scene ${className}`}>
      {detail ? (
        <MongoliaMap label={t("Аймгийн хил харах")} showReadout={false} />
      ) : (
        <svg
          ref={svg}
          className={`earth-sphere${zoomed ? " is-zoomed" : ""}`}
          viewBox="0 0 320 214"
          role="img"
          aria-label={t("Дэлхийн бөмбөрцөг дээрх Монгол Улс")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
          onClick={onClick}
        >
          <defs>
            <radialGradient id={`${id}-sea`} cx=".32" cy=".24" r=".8">
              <stop style={{ stopColor: "var(--earth-sea-1)" }} />
              <stop offset=".68" style={{ stopColor: "var(--earth-sea-2)" }} />
              <stop offset="1" style={{ stopColor: "var(--earth-sea-3)" }} />
            </radialGradient>
            <radialGradient id={`${id}-land`} cx=".34" cy=".22" r=".85" gradientUnits="objectBoundingBox">
              <stop style={{ stopColor: "var(--earth-land-1)" }} />
              <stop offset=".63" style={{ stopColor: "var(--earth-land-2)" }} />
              <stop offset="1" style={{ stopColor: "var(--earth-land-3)" }} />
            </radialGradient>
            <linearGradient id={`${id}-mn`}>
              <stop stopColor="#a697ff" /><stop offset=".55" stopColor="#82e4ff" /><stop offset="1" stopColor="#4ce4ee" />
            </linearGradient>
            <filter id={`${id}-bloom`} x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="2.4" />
            </filter>
            <clipPath id={`${id}-disc`}><circle cx="160" cy="107" r={radius} /></clipPath>
          </defs>
          <circle cx="160" cy="107" r={radius} fill={`url(#${id}-sea)`} />
          <g clipPath={`url(#${id}-disc)`}>
            <path data-earth-layer="land" d={initialPath(land)} fill={`url(#${id}-land)`} />
            <path data-earth-layer="borders" id={`${id}-borders`} d={initialPath(borders)} fill="none" style={{ stroke: "var(--earth-border)" }} strokeOpacity=".85" strokeWidth=".65" strokeLinejoin="round" />
            <use href={`#${id}-borders`} className="earth-border-glow" fill="none" pointerEvents="none" />
            <path data-earth-layer="grid" d={initialPath(grid)} fill="none" style={{ stroke: "var(--earth-grid)" }} strokeOpacity=".13" strokeWidth=".45" />
            <path data-earth-layer="country" id={`${id}-country`} d={initialPath(country)} fill={`url(#${id}-mn)`} />
            <use href={`#${id}-country`} fill="none" stroke="#81dbff" strokeWidth="2.4" filter={`url(#${id}-bloom)`} opacity=".85" pointerEvents="none" />
            <use href={`#${id}-country`} fill="none" stroke="#d5f6ff" strokeWidth=".7" strokeLinejoin="round" pointerEvents="none" />
          </g>
          <circle cx="160" cy="107" r={radius} style={{ stroke: "var(--earth-rim)" }} strokeOpacity=".45" strokeWidth=".65" fill="none" />
        </svg>
      )}
      <div className="earth-controls">
        <button type="button" title={toggleLabel} aria-label={toggleLabel} onClick={() => { reset(); setDetail(!detail); }}>
          {detail ? <Globe2 size={16} /> : <MapIcon size={16} />}
        </button>
      </div>
    </div>
  );
}
