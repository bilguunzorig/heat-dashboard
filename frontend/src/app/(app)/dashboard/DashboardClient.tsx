"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  Clock3,
  BatteryWarning,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Droplets,
  Eye,
  EyeOff,
  Flame,
  MapPinned,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Thermometer,
  WifiOff,
  X,
} from "lucide-react";

import {
  getDevices,
  fmtTime,
  val,
  type Device,
  type Reading,
} from "@/lib/api";
import { useMeterHistory } from "@/hooks/use-meter-history";
import MeterPicker from "./MeterPicker";
import { matchesMeter, meterStatus, staleReading, useSystem } from "@/lib/system";
import "./dashboard.css";
import GatewayMap from "@/components/GatewayMap";
import { useI18n } from "@/lib/i18n";

const KEY = "heat-dashboard-prefs-v1";

const CHART_COLORS = [
  "var(--dashboard-chart-1)",
  "var(--dashboard-chart-2)",
  "var(--dashboard-chart-3)",
];

/* ───────────── Preferences (saved in the browser) ───────────── */
const WIDGETS: Record<string, string> = {
  kpi: "Үзүүлэлтүүд",
  chart: "Өгөгдлийн харагдац",
  detail: "Сонгосон тоолуур",
  list: "Төхөөрөмжүүд",
  map: "Гейтвэйнуудын зураг",
};

const DEF = {
  density: "cozy",
  chart: "area",
  range: "all",
  series: ["supply", "ret"],
  order: ["kpi", "chart", "detail", "list", "map"],
  hidden: [] as string[],
  auto: true,
  view: "chart",
};
type Prefs = typeof DEF;

const SERIES = [
  { k: "supply", n: "Нийлүүлэх" },
  { k: "ret", n: "Буцах" },
  { k: "dt", n: "Зөрүү (Δ)" },
] as const;
type SKey = (typeof SERIES)[number]["k"];

const ALARMS = [
  { k: "leak_alarm", l: "Ус алдалт", Icon: Droplets },
  { k: "temperature_error", l: "Температурын алдаа", Icon: Thermometer },
  { k: "battery_undervoltage", l: "Батарей сул", Icon: BatteryWarning },
] as const;

type St = "ok" | "issue" | "offline";
type Filter = "all" | St;
const ST: Record<St, { l: string; c: string }> = {
  ok: { l: "Хэвийн", c: "var(--dashboard-status-ok)" },
  issue: { l: "Анхаарах", c: "var(--dashboard-status-issue)" },
  offline: { l: "Холбоогүй", c: "var(--dashboard-status-offline)" },
};

const VIEW_OPTS: [string, string][] = [
  ["chart", "График"],
  ["gauges", "Заагуур"],
  ["heat", "Дулааны зураг"],
  ["table", "Хүснэгт"],
];

/* ───────────── Small building blocks ───────────── */
function Seg({
  v,
  set,
  opts,
}: {
  v: string;
  set: (x: string) => void;
  opts: [string, string][];
}) {
  return (
    <div className="seg">
      {opts.map(([k, l]) => (
        <button
          key={k}
          type="button"
          data-on={v === k}
          aria-pressed={v === k}
          onClick={() => set(k)}
          className="flex-1 whitespace-nowrap px-2.5 py-1.5 text-xs font-medium"
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function Sec({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <div className="drawer-section">
      <p className="mu mb-2 text-[12px]">{t}</p>
      {children}
    </div>
  );
}

function Gauge({
  label,
  value,
  lo,
  hi,
  color,
}: {
  label: string;
  value: number | null;
  lo: number;
  hi: number;
  color: string;
}) {
  const C = Math.PI * 52;
  const f = value == null ? 0 : Math.min(1, Math.max(0, (value - lo) / (hi - lo || 1)));
  const arc = "M8 62 A52 52 0 0 1 112 62";
  return (
    <div className="mini text-center">
      <svg viewBox="0 0 120 70" className="mx-auto w-full max-w-[190px]">
        <path d={arc} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={10} strokeLinecap="round" />
        <path
          d={arc}
          fill="none"
          stroke={color}
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${f * C} ${C}`}
          style={{ transition: "stroke-dasharray .4s" }}
        />
        <text x="60" y="58" textAnchor="middle" fontSize="19" fontWeight="700" fill="currentColor">
          {value == null ? "—" : `${value.toFixed(1)}°`}
        </text>
      </svg>
      <p className="text-sm font-semibold">{label}</p>
      <p className="text-[11px] opacity-60">
        {lo.toFixed(0)}° – {hi.toFixed(0)}°
      </p>
    </div>
  );
}

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  on,
  active,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: React.ElementType;
  on?: () => void;
  active?: boolean;
}) {
  const Tile = on ? "button" : "div";
  return (
    <Tile
      onClick={on}
      aria-pressed={on ? active : undefined}
      className="card kpi text-left"
      style={{ cursor: on ? "pointer" : undefined }}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="mu text-[13px]">{label}</span>
        <span className="metric-icon">
          <Icon size={15} />
        </span>
      </div>
      <div className="mt-1">
        <div className="kpi-value text-2xl font-semibold leading-none">{value}</div>
        {hint && <p className="mu mt-1.5 text-[12px]">{hint}</p>}
      </div>
    </Tile>
  );
}


function loadPreferences(): Prefs {
  try {
    const saved = localStorage.getItem(KEY);
    if (!saved) return DEF;
    const p = { ...DEF, ...JSON.parse(saved) } as Prefs;
    p.order = [...new Set([...p.order, ...DEF.order])].filter((k) => DEF.order.includes(k));
    p.hidden = p.hidden.filter((key) => DEF.order.includes(key));
    p.series = p.series.filter((key) => SERIES.some((s) => s.k === key));
    if (!p.series.length) p.series = DEF.series;
    if (!VIEW_OPTS.some(([view]) => view === p.view)) p.view = DEF.view;
    return p;
  } catch {
    return DEF;
  }
}

function quantity(value: number | null | undefined, unit: string) {
  return value == null ? "—" : value + " " + unit;
}

function Trend({ readings, loading }: { readings: Reading[]; loading: boolean }) {
  const { t } = useI18n();
  const samples = readings.slice(-48);
  const series = [samples.map((r) => r.supply_temp_c), samples.map((r) => r.return_temp_c)];
  const values = series.flat().filter((n): n is number => n != null);
  if (!values.length) return <p className="my-auto">{t(loading ? "Ачаалж байна..." : "Мэдээлэл ирээгүй")}</p>;
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const start = Date.parse(samples[0].time);
  const duration = Date.parse(samples[samples.length - 1].time) - start;
  const x = (i: number) => duration ? 5 + 390 * (Date.parse(samples[i].time) - start) / duration : 200;
  const y = (n: number) => span ? 92 - ((n - low) / span) * 78 : 53;
  return (
    <svg viewBox="0 0 400 106" aria-hidden="true" preserveAspectRatio="none">
      {[14, 40, 66, 92].map((row) => <path key={row} d={"M0 " + row + "h400"} stroke="#ffffff24" strokeDasharray="3 4" />)}
      {series.map((line, i) => (
        <g key={i} color={i ? "#57e7f6" : "#c6baff"}>
          <path stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" fill="none"
            vectorEffect="non-scaling-stroke"
            d={line.map((v, j) => v == null ? "" : (line[j-1] == null ? "M" : "L") + x(j) + " " + y(v)).join(" ")} />
          {line.map((v, j) => v != null && line[j+1] == null &&
            <circle key={j} cx={x(j)} cy={y(v)} r="3.5" fill="currentColor" stroke="#fff" />)}
        </g>
      ))}
    </svg>
  );
}

/* ───────────── Page ───────────── */
export default function DashboardPage() {
  const { t } = useI18n();
  const label = (d: Device) =>
    d.meter_address ? `${t("Тоолуур")} ${d.meter_address}` : d.name || d.dev_eui;

  const { user, status, checkedAt } = useSystem();
  const isStaff = user.is_staff;
  const offlineHours = status?.offline_hours ?? 36;
  const [prefs, setPrefs] = useState<Prefs>(() => isStaff ? loadPreferences() : DEF);
  const drawer = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [devices, setDevices] = useState<Device[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [loadError, setError] = useState("");
  const [tick, setTick] = useState(0);
  const { rows: readings, loading: busy, error: historyError } = useMeterHistory(selected, tick);
  const error = loadError;
  const [stamp, setStamp] = useState<Date | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState<number | null>(null);
  const [playing, setPlay] = useState(false);
  const [hm, setHm] = useState<SKey>("supply");
  const [sort, setSort] = useState<{ k: "i" | SKey; d: 1 | -1 }>({ k: "i", d: -1 });
  useEffect(() => {
    if (open) drawer.current?.showModal();
  }, [open]);

  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) =>
    setPrefs((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    if (!isStaff) return;
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
  }, [prefs, isStaff]);

  useEffect(() => {
    let current = true;
    getDevices()
      .then((devices) => {
        if (!current) return;
        setDevices(devices);
        setSelected((id) => devices.some((d) => d.id === id) ? id : devices[0]?.id ?? null);
        setStamp(new Date());
        setError("");
      })
      .catch((e) => { if (current) setError(String(e)); });
    return () => { current = false; };
  }, [tick]);

  function chooseMeter(id: number) {
    setSelected(id);
    setIdx(null);
    setPlay(false);
  }

  const refresh = useCallback(() => {
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!prefs.auto) return;
    const id = setInterval(refresh, 30000);
    return () => clearInterval(id);
  }, [prefs.auto, refresh]);

  // derived
  const colors = CHART_COLORS;
  const now = Math.max(stamp?.getTime() ?? 0, checkedAt);
  const statusOf = (d: Device): St => meterStatus(d, now, offlineHours);
  const withSt = devices.map((d) => ({ d, s: statusOf(d) }));
  const cnt = {
    ok: withSt.filter((x) => x.s === "ok").length,
    issue: withSt.filter((x) => x.s === "issue").length,
    offline: withSt.filter((x) => x.s === "offline").length,
  };

  const cur = devices.find((d) => d.id === selected);
  const latest = cur?.latest;

  const list = withSt.filter(
    (x) =>
      (filter === "all" || x.s === filter) &&
      (matchesMeter(x.d, q) || label(x.d).toLowerCase().includes(q.trim().toLowerCase()))
  );

  const curSt = cur ? statusOf(cur) : "offline";
  const delta = latest?.supply_temp_c != null && latest.return_temp_c != null
    ? Number((latest.supply_temp_c - latest.return_temp_c).toFixed(1)) : null;

  const chartData = useMemo(() => {
    if (!readings.length) return [];
    const ts = readings.map((r) => new Date(r.time).getTime());
    const end = Math.max(...ts);
    const span = prefs.range === "24h" ? 864e5 : prefs.range === "7d" ? 6048e5 : Infinity;
    return readings
      .filter((_, i) => ts[i] >= end - span)
      .map((r) => ({
        t: fmtTime(r.time),
        iso: r.time,
        timestamp: Date.parse(r.time),
        supply: r.supply_temp_c,
        ret: r.return_temp_c,
        dt:
          r.supply_temp_c != null && r.return_temp_c != null
            ? +(r.supply_temp_c - r.return_temp_c).toFixed(1)
            : null,
      }));
  }, [readings, prefs.range]);

  const last = Math.max(0, chartData.length - 1);
  const cursor = Math.min(idx ?? last, last);
  const at = chartData[cursor];
  const play = playing && cursor < last;
  useEffect(() => {
    if (!play) return;
    const id = window.setTimeout(() => {
      setIdx(cursor + 1);
      if (cursor + 1 >= last) setPlay(false);
    }, 250);
    return () => clearTimeout(id);
  }, [play, cursor, last]);

  const rng = (k: SKey): [number, number] => {
    const v = chartData.map((x) => x[k]).filter((x): x is number => typeof x === "number");
    return v.length ? [Math.min(...v), Math.max(...v)] : [0, 1];
  };
  const ext: Record<SKey, [number, number]> = { supply: rng("supply"), ret: rng("ret"), dt: rng("dt") };

  const avg = (k: SKey) => {
    const v = chartData.map((x) => x[k]).filter((x): x is number => typeof x === "number");
    return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) + "°" : "—";
  };

  const exportCsv = () => {
    const rows = [
      "time,supply,return,delta",
      ...chartData.map((r) => `${r.iso},${r.supply ?? ""},${r.ret ?? ""},${r.dt ?? ""}`),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([rows.join("\n")], { type: "text/csv" }));
    a.download = `readings-${selected}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const move = (i: number, d: number) => {
    const o = [...prefs.order];
    [o[i], o[i + d]] = [o[i + d], o[i]];
    set("order", o);
  };

  const dense = prefs.density === "compact";
  const style = {
    "--bg": "var(--dashboard-bg)",

    "--cs": "var(--dashboard-card)",
    "--bd": "var(--dashboard-border)",
    "--tx": "var(--dashboard-text)",
    "--mu": "var(--dashboard-muted)",
    "--ac": "var(--dashboard-accent)",
    "--hero": "var(--dashboard-hero)",
    "--ht": "var(--dashboard-text)",
    "--sh": "none",
    "--p": dense ? "12px" : "clamp(15px, 1.5vw, 22px)",
    "--g": dense ? "10px" : "16px",

  } as React.CSSProperties;

  /* ───────────── Widgets ───────────── */
  const cols: ["i" | SKey, string][] = [
    ["i", t("Цаг")],
    ...SERIES.filter((s) => prefs.series.includes(s.k)).map(
      (s): ["i" | SKey, string] => [s.k, t(s.n)]
    ),
  ];
  const rows = chartData
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => sort.d * ((a[sort.k] ?? -Infinity) - (b[sort.k] ?? -Infinity)))
    .slice(0, 200);
  const inspect = (i: number) => {
    setPlay(false);
    setIdx(i);
    set("view", "gauges");
  };

  const V: Record<string, React.ReactNode> = {
    gauges: (
      <div className="flex h-full flex-col justify-between gap-3 overflow-auto">
        <div className="grid grid-cols-3 gap-3">
          {SERIES.map((s, i) => (
            <Gauge
              key={s.k}
              label={t(s.n)}
              value={at?.[s.k] ?? null}
              lo={ext[s.k][0]}
              hi={ext[s.k][1]}
              color={colors[i]}
            />
          ))}
        </div>
        <div className="mini">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <button
              className="btn"
              onClick={() => {
                if (!play && cursor >= last) setIdx(0);
                setPlay(!play);
              }}
            >
              {play ? <Pause size={14} /> : <Play size={14} />}
              {play ? t("Зогсоох") : t("Тоглуулах")}
            </button>
            <span className="font-semibold">{at?.t}</span>
            <button
              className="btn"
              disabled={idx === null}
              onClick={() => {
                setIdx(null);
                setPlay(false);
              }}
            >
              {t("Сүүлийн заалт")}
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={last}
            value={cursor}
            onChange={(e) => {
              setPlay(false);
              setIdx(Number(e.target.value));
            }}
            className="w-full"
            style={{ accentColor: "var(--ac)" }}
            aria-label={t("Цаг сонгох")}
          />
        </div>
      </div>
    ),

    heat: (() => {
      const grid: Record<string, { s: number; n: number }[]> = {};
      const days: string[] = [];
      chartData.forEach((r) => {
        const v = r[hm];
        const h = +r.t.slice(11, 13);
        if (typeof v !== "number" || isNaN(h)) return;
        const d = r.t.slice(0, 10);
        if (!grid[d]) {
          grid[d] = Array.from({ length: 24 }, () => ({ s: 0, n: 0 }));
          days.push(d);
        }
        grid[d][h].s += v;
        grid[d][h].n++;
      });
      const [lo, hi] = ext[hm];
      const col = colors[SERIES.findIndex((s) => s.k === hm)];
      return (
        <div className="flex h-full flex-col gap-3 overflow-auto">
          <Seg
            v={hm}
            set={(x) => setHm(x as SKey)}
            opts={SERIES.map((s): [string, string] => [s.k, t(s.n)])}
          />
          <div className="min-w-[420px]">
            <div className="mb-1 ml-24 flex text-[10px] opacity-60">
              {Array.from({ length: 24 }, (_, h) => (
                <span key={h} className="flex-1 text-center">
                  {h % 3 === 0 ? h : ""}
                </span>
              ))}
            </div>
            {days.slice(-10).map((d) => (
              <div key={d} className="mb-1 flex items-center gap-1">
                <span className="w-[92px] shrink-0 text-xs opacity-70">{d}</span>
                {grid[d].map((c, h) => {
                  const a = c.n ? c.s / c.n : null;
                  return (
                    <button
                      key={h}
                      disabled={a === null}
                      title={
                        a === null
                          ? `${d} ${h}:00 — ${t("мэдээгүй")}`
                          : `${d} ${h}:00 — ${a.toFixed(1)}°`
                      }
                      className="h-6 flex-1 rounded-[4px]"
                      style={{
                        background:
                          a === null
                            ? "color-mix(in srgb,currentColor 6%,transparent)"
                            : `color-mix(in srgb,${col} ${Math.round(12 + ((a - lo) / (hi - lo || 1)) * 88)}%,transparent)`,
                      }}
                      onClick={() =>
                        inspect(chartData.findIndex((r) => r.t.slice(0, 10) === d && +r.t.slice(11, 13) === h))
                      }
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <p className="text-xs opacity-60">
            {t("Өнгө хурц байх тусам температур өндөр. Нүдэн дээр дарвал тухайн цагийн заалтыг заагуураар харуулна.")}
          </p>
        </div>
      );
    })(),

    table: (
      <div className="bd h-full overflow-auto rounded-xl">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0" style={{ background: "var(--surface-strong)" }}>
            <tr>
              {cols.map(([k, l]) => (
                <th key={k} className="p-0">
                  <button
                    className="w-full px-3 py-2 text-left text-xs font-semibold"
                    onClick={() => setSort((s) => ({ k, d: s.k === k ? ((-s.d) as 1 | -1) : -1 }))}
                  >
                    {l} {sort.k === k ? (sort.d === 1 ? "↑" : "↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.i}
                onClick={() => inspect(r.i)}
                className="cursor-pointer border-t hover:bg-white/10"
                style={{ borderColor: "color-mix(in srgb,currentColor 12%,transparent)" }}
              >
                <td className="px-3 py-1.5 opacity-80">{r.t}</td>
                {cols.slice(1).map(([k]) => {
                  const v = r[k as SKey];
                  const [lo, hi] = ext[k as SKey];
                  return (
                    <td
                      key={k}
                      className="px-3 py-1.5 font-semibold"
                      style={{
                        color:
                          v === hi
                            ? "var(--dashboard-chart-high)"
                            : v === lo
                              ? "var(--dashboard-chart-low)"
                              : undefined,
                      }}
                    >
                      {v == null ? "—" : `${v}°`}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
  };

  function showMeters(next: Filter) {
    setFilter(next);
    setQ("");
    if (prefs.hidden.includes("list")) set("hidden", prefs.hidden.filter((k) => k !== "list"));
    requestAnimationFrame(() => document.getElementById("meter-list")?.scrollIntoView({ block: "start" }));
  }

  const W: Record<string, React.ReactNode> = {
    kpi: (
      <div key="kpi" className="kpi-grid">
        <Kpi
          label={t("Нийт тоолуур")}
          value={devices.length}
          hint={t("Бүгдийг харуулах")}
          icon={Cpu}
          on={() => showMeters("all")}
          active={filter === "all"}
        />
        <Kpi
          label={t("Анхаарах")}
          value={cnt.issue}
          hint={t("Алдаа, дохио бүхий")}
          icon={AlertTriangle}
          on={() => showMeters("issue")}
          active={filter === "issue"}
        />
        <Kpi
          label={t("Холбоогүй")}
          value={cnt.offline}
          hint={`${offlineHours} ${t("цагаас дээш мэдээгүй")}`}
          icon={WifiOff}
          on={() => showMeters("offline")}
          active={filter === "offline"}
        />
        <Kpi
          label={t("Хуримтлагдсан дулаан")}
          value={`${val(latest?.accumulated_heat_kwh)} ${t("кВт·ц")}`}
          hint={`${t("Урсгал")} ${val(latest?.accumulated_flow_m3)} ${t("м³")}`}
          icon={Flame}
        />
      </div>
    ),

    chart: (
      <section key="chart" id="temperature-chart" tabIndex={-1} className="card">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Activity size={18} className="text-[var(--muted-foreground)]" />
              {t("Температурын хяналт")}
            </h2>
            <p className="mu mt-1 text-[13px]">
              {t("Нийлүүлэх болон буцах температурын өөрчлөлт")}
            </p>
          </div>
          <div className="view-selector">
            <Seg
              v={prefs.view}
              set={(x) => set("view", x)}
              opts={VIEW_OPTS.map(([k, l]): [string, string] => [k, t(l)])}
            />
          </div>
        </div>

        <div className="chart-controls mb-3 flex flex-wrap items-center gap-2">
          <span className={`flex flex-wrap gap-2 ${prefs.view === "chart" || prefs.view === "table" ? "" : "hidden"}`}>
          {SERIES.map((s, i) => {
            const on = prefs.series.includes(s.k);
            return (
              <button
                key={s.k}
                className="btn"
                aria-pressed={on}
                disabled={on && prefs.series.length === 1}
                style={{ opacity: on ? 1 : 0.7 }}
                onClick={() =>
                  set("series", on ? prefs.series.filter((x) => x !== s.k) : [...prefs.series, s.k])
                }
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[i] }} />
                {t(s.n)}
              </button>
            );
          })}
          </span>
          <span className="ml-auto flex max-w-full flex-wrap items-center gap-2">
            <Seg
              v={prefs.range}
              set={(x) => { setIdx(null); setPlay(false); set("range", x); }}
              opts={[
                ["24h", t("24 цаг")],
                ["7d", t("7 хоног")],
                ["all", t("Бүгд")],
              ]}
            />
            <button
              className="btn"
              onClick={exportCsv}
              title={t("CSV татах")}
              disabled={!chartData.length}
            >
              <Download size={15} /> CSV
            </button>
          </span>
        </div>

        <div
          className="chart-frame"
          style={{ opacity: busy ? 0.55 : 1 }}
        >
          {historyError && !readings.length ? (
            <div className="flex h-full flex-col items-center justify-center gap-3" role="alert">
              <p>{t("Мэдээлэл татахад алдаа гарлаа")}</p>
              <button className="btn" onClick={refresh}>{t("Дахин оролдох")}</button>
            </div>
          ) : busy && !readings.length ? <p role="status" className="mu py-12 text-center">{t("Ачаалж байна...")}</p> : chartData.length > 0 ? (
            prefs.view !== "chart" ? (
              V[prefs.view]
            ) : (
            <ResponsiveContainer
              width="100%"
              height="100%"
              minWidth={0}
              minHeight={0}
            >
              <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 5 }}>
                <CartesianGrid stroke="currentColor" strokeOpacity={0.12} strokeDasharray="4 6" vertical={false} />
                <XAxis
                  dataKey="timestamp"
                  type={prefs.chart === "bar" ? "category" : "number"}
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(v) => fmtTime(new Date(Number(v)).toISOString()).slice(5, 16)}
                  tick={{ fill: "currentColor", fillOpacity: 0.65, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={25}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fill: "currentColor", fillOpacity: 0.65, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}°`}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--surface-strong)",
                    color: "var(--ht)",
                    border: "1px solid rgba(128,128,128,.35)",
                    borderRadius: 14,
                  }}
                  labelFormatter={(v) => fmtTime(new Date(Number(v)).toISOString())}
                  labelStyle={{ opacity: 0.7, marginBottom: 6 }}
                  formatter={(v) => (v == null ? "—" : `${v}°`)}
                />
                {SERIES.map((s, i) => {
                  if (!prefs.series.includes(s.k)) return null;
                  const c = colors[i];
                  if (prefs.chart === "bar")
                    return <Bar isAnimationActive={false} key={s.k} dataKey={s.k} name={t(s.n)} fill={c} radius={[4, 4, 0, 0]} />;
                  if (prefs.chart === "area")
                    return (
                      <Area isAnimationActive={false}
                        key={s.k}
                        type="monotone"
                        dataKey={s.k}
                        name={t(s.n)}
                        stroke={c}
                        fill={c}
                        fillOpacity={0.12}
                        strokeWidth={2}
                        dot={chartData.length === 1}
                        />
                    );
                  return (
                    <Line isAnimationActive={false}
                      key={s.k}
                      type="monotone"
                      dataKey={s.k}
                      name={t(s.n)}
                      stroke={c}
                      strokeWidth={3}
                      dot={chartData.length === 1}
                    />
                  );
                })}
              </ComposedChart>
            </ResponsiveContainer>
            )
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center opacity-70">
              <Thermometer size={38} className="mb-3" />
              <p className="font-semibold">{t("Энэ хугацаанд температурын мэдээлэл алга")}</p>
              <p className="mt-1 text-xs">
                {t('Хугацааг "Бүгд" болгох эсвэл өөр тоолуур сонгоно уу')}
              </p>
            </div>
          )}
        </div>

        <div className="chart-stats mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [t("Дундаж нийлүүлэх"), avg("supply")],
            [t("Дундаж буцах"), avg("ret")],
            [t("Дундаж зөрүү"), avg("dt")],
            [t("Хэмжилтийн тоо"), String(chartData.length)],
          ].map(([l, v]) => (
            <div key={l} className="mini">
              <p className="mu text-[12px]">{l}</p>
              <p className="num mt-1 text-lg font-semibold leading-none">{v}</p>
            </div>
          ))}
        </div>
      </section>
    ),

    detail: (
      <section key="detail" className="card meter-detail">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">
              {cur ? label(cur) : t("Тоолуур сонгоно уу")}
            </h2>
            <p className="mu mt-1 text-[12px]">
              {cur?.last_seen_at
                ? `${t("Сүүлд холбогдсон")}: ${fmtTime(cur.last_seen_at)}`
                : t("Мэдээлэл ирээгүй")}
            </p>
          </div>
          <span className="text-[13px]" style={{ color: ST[curSt].c }}>
            {t(ST[curSt].l)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [t("Дулаан"), quantity(latest?.accumulated_heat_kwh, t("кВт·ц"))],
            [t("Урсгал"), quantity(latest?.accumulated_flow_m3, t("м³"))],
            [t("Чадал"), quantity(latest?.power_kw, t("кВт"))],
            [t("Батарей"), quantity(latest?.battery_v, "V")],
            ["RSSI", quantity(latest?.rssi, "dBm")],
            ["SNR", quantity(latest?.snr, "dB")],
          ].map(([l, v]) => (
            <div key={l} className="mini">
              <p className="mu text-[12px]">{l}</p>
              <p className="num mt-1 text-lg font-semibold leading-none">{v}</p>
            </div>
          ))}
        </div>

        <div className="meter-signals">
          {ALARMS.map(({ k, l, Icon }) => {
            const on = !!latest?.[k];
            return (
              <span
                key={k}
                className="chip"
                style={{ color: on ? "var(--dashboard-alert)" : "var(--muted-foreground)" }}
              >
                <Icon size={13} />
                {t(l)} <strong>{!latest ? "—" : on ? t("идэвхтэй") : t("хэвийн")}</strong>
              </span>
            );
          })}
        </div>
      </section>
    ),

    list: (
      <section key="list" id="meter-list" className="card">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-base font-semibold">
            {t("Төхөөрөмжүүд")} <span className="mu text-sm font-normal">{list.length}</span>
          </h2>
          <label className="btn !pr-3">
            <Search size={14} />
            <input
              type="search" aria-label={t("Тоолуур хайх")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("Тоолуур хайх")}
              className="w-24 bg-transparent text-xs outline-none sm:w-40"
            />
          </label>
          <Seg
            v={filter}
            set={(x) => setFilter(x as Filter)}
            opts={[
              ["all", t("Бүгд")],
              ["ok", t("Хэвийн")],
              ["issue", t("Анхаарах")],
              ["offline", t("Холбоогүй")],
            ]}
          />
        </div>

        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ d, s }) => (
            <button
              key={d.id}
              type="button"
              onClick={() => { chooseMeter(d.id); document.querySelector(".meter-summary")?.scrollIntoView({ block: "start" }); }}
              className="device-card"
              aria-pressed={d.id === selected}
              data-selected={d.id === selected}
            >
              <span className="size-2 shrink-0 rounded-full" style={{ background: ST[s].c }} title={t(ST[s].l)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{label(d)}</span>
                <span className="mu block truncate text-[11px]">
                  {d.last_seen_at ? fmtTime(d.last_seen_at) : t("Мэдээлэл ирээгүй")}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="num block text-sm font-semibold leading-none">
                  {val(d.latest?.supply_temp_c)}°
                </span>
                <span className="mu block text-[11px]">
                  {t("буцах")} {val(d.latest?.return_temp_c)}°
                </span>
              </span>
            </button>
          ))}
          {!list.length && (
            <p className="mu py-6 text-center text-sm md:col-span-2 xl:col-span-3">
              {t("Тохирох төхөөрөмж олдсонгүй. Хайлт эсвэл шүүлтүүрээ өөрчилнө үү.")}
            </p>
          )}
        </div>
      </section>
    ),

    map: <GatewayMap refreshKey={tick} />,
  };


  function openGatewayMap() {
    if (prefs.hidden.includes("map")) set("hidden", prefs.hidden.filter((k) => k !== "map"));
    requestAnimationFrame(() => {
      document.getElementById("gateway-map")?.scrollIntoView({ block: "start" });
    });
  }

  return (
      <div className="dash" style={style}>
        <div className="mx-auto flex max-w-[1400px] flex-col" style={{ gap: "var(--g)" }}>
          {/* Header */}
          <header className="dash-header flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("Хяналтын самбар")}</h1>
              <p className="mu mt-1 text-[13px]">
                {t("Дулаан тоолуурын системийн төлөв")}
                {stamp ? ` · ${t("Шинэчилсэн")} ${fmtTime(stamp.toISOString()).slice(11, 16)}` : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isStaff && (
                <button className="btn btn-accent min-h-10" onClick={openGatewayMap}>
                  <MapPinned size={16} /> {t("Гейтвэй харьцуулах")}
                </button>
              )}
              <button
                className="btn min-h-10"
                onClick={refresh}
                disabled={busy}
                aria-label={t("Шинэчлэх")}
                title={t("Шинэчлэх")}
              >
                <RefreshCw size={15} className={busy ? "animate-spin" : ""} />
                {t("Шинэчлэх")}
              </button>
              {isStaff === true && (
                <button className="btn min-h-10" onClick={() => setOpen(true)} aria-haspopup="dialog">
                  <SlidersHorizontal size={15} /> {t("Тохируулга")}
                </button>
              )}
            </div>
          </header>

          <section className="hero meter-summary" aria-label={t("Сонгосон тоолуур")}>
            <div className="meter-main">
              <div className="meter-name">
                <MeterPicker devices={devices} current={cur} label={label} onChoose={chooseMeter} loading={!stamp && !error} />
                {cur && <span className="meter-state" data-state={curSt}>
                  {t(curSt !== "offline" && staleReading(cur, now, offlineHours) ? "Уншилт хоцорсон" : ST[curSt].l)}
                </span>}
              </div>
              <dl className="meter-values">
                {SERIES.map(({ k, n }, i) => {
                  const value = [latest?.supply_temp_c, latest?.return_temp_c, delta][i];
                  return <div key={k}>
                    <dt>{t(n)}</dt>
                    <dd>{val(value)}{value != null && <small>°C</small>}</dd>
                  </div>;
                })}
              </dl>
              <div className="meter-updated">
                <Clock3 size={14} aria-hidden="true" />
                <span>{t("Сүүлийн уншилт")}</span>
                <time dateTime={latest?.time}>{latest ? fmtTime(latest.time) : "—"}</time>
              </div>
              {stamp && (error || historyError) && (
                <p className="mt-2 text-xs text-amber-200">{t("Сүүлд авсан өгөгдлийг харуулж байна")}</p>
              )}
            </div>
            <div className="meter-trend">
              <div className="flex items-center justify-between gap-3">
                <span>{t("Сүүлийн уншилтууд")}</span>
                {!error && !prefs.hidden.includes("chart") && (
                  <a href="#temperature-chart" className="chart-jump" onClick={() => set("view", "chart")}>
                    {t("График")} <ArrowDownRight size={15} aria-hidden="true" />
                  </a>
                )}
              </div>
              {historyError && !readings.length ? <p role="alert">{t("Мэдээлэл татахад алдаа гарлаа")}</p> : <Trend readings={readings} loading={busy} />}
            </div>
          </section>

          {(error || (historyError && readings.length > 0)) && (
            <div className="card" role="alert" style={{ borderColor: "var(--dashboard-alert)" }}>
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-[var(--dashboard-alert)]" />
                <p className="text-sm font-semibold">{t("Мэдээлэл татахад алдаа гарлаа")}</p>
                <button className="btn ml-auto" onClick={refresh} disabled={busy}>
                  <RefreshCw size={14} /> {t("Дахин оролдох")}
                </button>
              </div>
              {stamp && <p className="mu mt-2 text-[13px]">{t("Сүүлд авсан өгөгдлийг харуулж байна")}</p>}
            </div>
          )}
          {stamp && (
            <div className="dashboard-widgets">
              {prefs.order
                .filter((k) => !prefs.hidden.includes(k) && (k !== "map" || isStaff))
                .map((k) => <div className="dashboard-widget" data-widget={k} key={k}>{W[k]}</div>)}
            </div>
          )}
        </div>

        {/* Customise drawer */}
        {isStaff === true && open && (
          <dialog
            ref={drawer}
            className="settings-dialog"
            aria-label={t("Тохируулга")}
            onClose={() => setOpen(false)}
            onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close(); }}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="drawer h-full w-full max-w-[380px] space-y-5 overflow-y-auto p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="mu text-[12px]">{t("Workspace settings")}</p>
                  <h3 className="mt-1.5 text-lg font-semibold tracking-tight">{t("Тохируулга")}</h3>
                </div>
                <button
                  className="btn !px-2.5"
                  onClick={() => drawer.current?.close()}
                  aria-label={t("Хаах")}
                >
                  <X size={15} />
                </button>
              </div>

              <Sec t={t("Нягтрал")}>
                <Seg
                  v={prefs.density}
                  set={(x) => set("density", x)}
                  opts={[
                    ["compact", t("Нягт")],
                    ["cozy", t("Тайван")],
                  ]}
                />
              </Sec>
              <Sec t={t("Графикийн төрөл")}>
                <Seg
                  v={prefs.chart}
                  set={(x) => set("chart", x)}
                  opts={[
                    ["line", t("Шугам")],
                    ["area", t("Талбай")],
                    ["bar", t("Багана")],
                  ]}
                />
              </Sec>

              <Sec t={t("Самбарын дараалал ба харагдах байдал")}>
                <div className="space-y-2">
                  {prefs.order.map((k, i) => {
                    const hid = prefs.hidden.includes(k);
                    return (
                      <div
                        key={k}
                        className="bd flex items-center gap-2 p-2 text-sm"
                        style={{ borderRadius: 12, opacity: hid ? 0.5 : 1 }}
                      >
                        <span className="flex-1 font-semibold">{t(WIDGETS[k])}</span>
                        <button
                          className="btn"
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                          aria-label={t("Дээш")}
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          className="btn"
                          disabled={i === prefs.order.length - 1}
                          onClick={() => move(i, 1)}
                          aria-label={t("Доош")}
                        >
                          <ChevronDown size={14} />
                        </button>
                        <button
                          className="btn"
                          aria-label={hid ? t("Харуулах") : t("Нуух")}
                          onClick={() =>
                            set("hidden", hid ? prefs.hidden.filter((x) => x !== k) : [...prefs.hidden, k])
                          }
                        >
                          {hid ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </Sec>

              <button className="btn w-full justify-between" onClick={() => set("auto", !prefs.auto)}>
                {t("Автомат шинэчлэх (30 сек)")}
                <span
                  className="rounded-full px-2 py-0.5 text-xs"
                  style={prefs.auto ? { background: "var(--ac)", color: "#fff" } : { opacity: 0.6 }}
                >
                  {prefs.auto ? t("Асаалттай") : t("Унтраалттай")}
                </span>
              </button>

              <button className="btn w-full justify-center" onClick={() => setPrefs(DEF)}>
                <RotateCcw size={14} /> {t("Анхны байдалд оруулах")}
              </button>
            </aside>
          </dialog>
        )}
      </div>
  );
}
