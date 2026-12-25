"use client";

import { useId, useMemo, useState } from "react";

import { useI18n } from "@/lib/i18n";
import {
  MAP_HEIGHT,
  MAP_VIEWBOX,
  MAP_WIDTH,
  OUTLINE_PATHS,
  PREFECTURE_PATHS,
} from "@/lib/mongoliaMap";

type MongoliaMapProps = {
  value?: string;
  label?: string;
  caption?: string;
  className?: string;
  showReadout?: boolean;
};

type Prefecture = (typeof PREFECTURE_PATHS)[number];

export default function MongoliaMap({
  value,
  label,
  caption,
  className,
  showReadout = true,
}: MongoliaMapProps) {
  const { t } = useI18n();
  const uid = useId().replace(/:/g, "");
  const fillId = `map-fill-${uid}`;
  const [active, setActive] = useState<Prefecture | null>(null);

  const shape = useMemo(
    () => (
      <>
        {PREFECTURE_PATHS.map((prefecture, index) => (
          <path
            key={`${prefecture.name}-${index}`}
            className={`map-prefecture${active?.name === prefecture.name ? " is-active" : ""}`}
            d={prefecture.d}
            data-name={prefecture.nameMn}
            tabIndex={0}
            role="button"
            aria-label={t(prefecture.nameMn)}
            aria-pressed={active?.name === prefecture.name}
            onClick={() => setActive(prefecture)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setActive(prefecture);
              }
              if (event.key === "Escape") {
                setActive(null);
                event.currentTarget.blur();
              }
            }}
            fill={`url(#${fillId})`}
            fillRule="evenodd"
            stroke="rgba(255,255,255,0.34)"
            strokeWidth="0.55"
            strokeLinejoin="round"
          />
        ))}
        {OUTLINE_PATHS.map((path, index) => (
          <path
            key={`outline-${index}`}
            className="map-outline"
            d={path}
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.1"
            strokeLinejoin="round"
          />
        ))}
      </>
    ),
    [fillId, t, active],
  );

  return (
    <div
      className={`map-scene${active ? " has-active-region" : ""}${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={showReadout ? `${label ?? ""}: ${value ?? ""}` : label}
    >
      <span className="map-halo" aria-hidden="true" />

      <svg
        className="map-svg"
        viewBox={MAP_VIEWBOX}
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="group"
        aria-label={label}
      >
        <defs>
          <clipPath id={`map-clip-${uid}`}>
            {OUTLINE_PATHS.map((d, index) => <path key={index} d={d} />)}
          </clipPath>
          <linearGradient id={fillId} x1="12" y1="20" x2="300" y2="155" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7c6cff" stopOpacity="0.82" />
            <stop offset="0.55" stopColor="#22d3ee" stopOpacity="0.62" />
            <stop offset="1" stopColor="#3b82f6" stopOpacity="0.74" />
          </linearGradient>
        </defs>
        {shape}
      </svg>

      {showReadout && (
        <div className="map-readout" data-active={active ? "true" : "false"}>
          <div className="map-readout-row">
            <span className="map-readout-value num">{value}</span>
            <span className="map-readout-label">{active ? t(active.nameMn) : label}</span>
          </div>
          {caption && <span className="map-caption">{caption}</span>}
        </div>
      )}
      {!showReadout && active && <span className="map-hover-label">{t(active.nameMn)}</span>}
    </div>
  );
}
