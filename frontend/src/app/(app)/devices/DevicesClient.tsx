"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  ChevronLeft,
  ChevronRight,
  Radio,
  Search,
  WifiOff,
} from "lucide-react";
import MongoliaEarth from "@/components/MongoliaEarth";
import {
  getDevices,
  fmtTime,
  val,
  type Device,
} from "@/lib/api";
import { useI18n } from "@/lib/i18n";

import { useMeterHistory } from "@/hooks/use-meter-history";
import { matchesMeter, meterStatus, staleReading, useSystem } from "@/lib/system";

type Status = "ok" | "issue" | "offline";

export default function DevicesClient() {
  const { t } = useI18n();
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const { status, checkedAt } = useSystem();
  const [revision, setRevision] = useState(0);
  const sample = devices?.find((d) => d.id === selected)?.latest?.id ?? 0;
  const { rows: history, loading: loadingRows, error: historyError } = useMeterHistory(selected, sample + revision);
  const [pageIndex, setPageIndex] = useState(0);
  const pageSize = 50;
  const lastPage = Math.max(0, Math.ceil(history.length / pageSize) - 1);
  const page = Math.min(pageIndex, lastPage);
  const rows = useMemo(() => {
    const end = history.length - page * pageSize;
    return history.slice(Math.max(0, end - pageSize), end).reverse();
  }, [history, page]);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    let current = true;
    getDevices()
      .then((list) => {
        if (!current) return;
        setDevices(list);
        setSelected((id) => list.some((d) => d.id === id) ? id : list[0]?.id ?? null);
        setError("");
      })
      .catch((e) => { if (current) setError(String(e)); });
    return () => { current = false; };
  }, [checkedAt]);

  const statusOf = (d: Device): Status => meterStatus(d, checkedAt, status?.offline_hours ?? 36);
  const counts = { total: devices?.length ?? 0, ok: 0, issue: 0, offline: 0 };
  for (const device of devices ?? []) counts[statusOf(device)]++;

  const filtered = (devices ?? []).filter((device) => matchesMeter(device, q));

  const current = devices?.find((d) => d.id === selected) ?? null;
  const ST = {
    ok: { label: t("Хэвийн"), Icon: Radio, tone: "ok" },
    issue: { label: t("Анхаарах"), Icon: AlertTriangle, tone: "warn" },
    offline: { label: t("Холбоогүй"), Icon: WifiOff, tone: "offline" },
  } as const;

  if (error && !devices) {
    return (
      <div className="panel p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle size={20} className="mt-0.5 shrink-0 text-[var(--dashboard-alert)]" />
          <div>
            <p className="text-sm font-semibold">{t("Backend-тэй холбогдож чадсангүй")}</p>
            <p className="mt-1 text-[13px] text-[var(--muted-foreground)]">
              {t("Django server (runserver) ажиллаж байгаа эсэхийг шалгана уу.")}
            </p>
            <p className="mt-2 text-[11px] text-[var(--muted-foreground)]">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!devices) {
    return (
      <div className="panel p-8 text-center text-[13px] text-[var(--muted-foreground)]">
        {t("Төхөөрөмжүүдийг ачаалж байна...")}
      </div>
    );
  }

  const summary = [
    { label: t("Нийт"), value: counts.total, Icon: Cpu },
    { label: t("Хэвийн"), value: counts.ok, Icon: Radio },
    { label: t("Анхаарах"), value: counts.issue, Icon: AlertTriangle },
    { label: t("Холбоогүй"), value: counts.offline, Icon: WifiOff },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t("Device registry")}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            {t("Төхөөрөмж")}
          </h1>
          <p className="mt-2 text-[13px] text-[var(--muted-foreground)]">
            {t("Холбогдсон дулаан тоолуур ба тэдгээрийн уншилтын түүх")}
          </p>
        </div>
        <span className="chip">
          <Activity size={13} /> {counts.total} {t("тоолуур бүртгэлтэй")}
        </span>
      </div>

      {error && <p role="alert" className="muted">{t("Мэдээлэл татахад алдаа гарлаа")}</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {summary.map(({ label, value, Icon }) => (
          <div key={label} className="metric-card">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] text-[var(--muted-foreground)]">{label}</p>
              <span className="metric-icon"><Icon size={14} /></span>
            </div>
            <p className="num mt-3 text-2xl font-bold leading-none">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(228px,29%)_minmax(0,1fr)]">
        <section className="panel overflow-hidden">
          <div className="border-b border-[var(--surface-border)] p-4">
            <label className="flex items-center gap-2 rounded-full border border-[var(--surface-border)] bg-[var(--surface-highlight)] px-3 py-2">
              <Search size={14} className="text-[var(--muted-foreground)]" />
              <input type="search" aria-label={t("Тоолуур хайх")}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("Хайх...")}
                className="w-full bg-transparent text-xs outline-none"
              />
            </label>
          </div>
          <div className="max-h-[245px] lg:max-h-[620px] overflow-y-auto p-2">
            {filtered.map((d) => {
              const s = statusOf(d);
              const Icon = ST[s].Icon;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={d.id === selected}
                  onClick={() => { setPageIndex(0); setSelected(d.id); }}
                  className={`mb-1.5 flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-all ${
                    d.id === selected
                      ? "border-[var(--dashboard-accent)] bg-[var(--surface-highlight)] shadow-[inset_3px_0_0_var(--dashboard-accent)]"
                      : "border-transparent hover:border-[var(--surface-border)] hover:bg-[var(--surface-highlight)]"
                  }`}
                >
                  <span className="metric-icon !h-8 !w-8"><Cpu size={14} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">
                      {d.meter_address ? `${t("Тоолуур")} ${d.meter_address}` : d.name || d.dev_eui}
                    </span>
                    <span className="muted block truncate font-mono text-[10px]">{d.dev_eui}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block text-xs font-bold">{val(d.latest?.supply_temp_c)}°</span>
                    <Icon size={12} className={`ml-auto ${s === "ok" ? "text-status-ok" : s === "issue" ? "text-status-issue" : "text-status-offline"}`} />
                  </span>
                </button>
              );
            })}
            {!filtered.length && (
              <p className="muted p-6 text-center text-xs">{t("Хайлтад таарах төхөөрөмж олдсонгүй.")}</p>
            )}
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-5">
          {current && (
            <section className="panel p-5">
              <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(120px,36%)]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="chip font-mono">{current.dev_eui}</span>
                    <span className="chip">{statusOf(current) === "issue" && staleReading(current, checkedAt, status?.offline_hours ?? 36) ? t("Уншилт хоцорсон") : ST[statusOf(current)].label}</span>
                  </div>
                  <h2 className="mt-4 break-words text-xl font-bold tracking-tight">
                    {current.meter_address
                      ? `${t("Тоолуур")} ${current.meter_address}`
                      : current.name || current.dev_eui}
                  </h2>
                  <p className="muted mt-1 text-[12px]">
                    {t("Сүүлд холбогдсон")}: {fmtTime(current.last_seen_at)}
                  </p>
                  <dl className="mt-5 grid grid-cols-2 gap-3 2xl:grid-cols-4">
                    {[
                      [t("Нийлүүлэх"), `${val(current.latest?.supply_temp_c)}°`],
                      [t("Буцах"), `${val(current.latest?.return_temp_c)}°`],
                      [t("Дулаан"), `${val(current.latest?.accumulated_heat_kwh)} ${t("кВт·ц")}`],
                      [t("Урсгал"), `${val(current.latest?.accumulated_flow_m3)} ${t("м³")}`],
                    ].map(([label, value]) => (
                      <div key={label} className="panel-inset p-3">
                        <dt className="muted text-[11px]">{label}</dt>
                        <dd className="num mt-1 text-sm font-bold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <MongoliaEarth />
              </div>
            </section>
          )}

          <section className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--surface-border)] px-5 py-4">
              <div>
                <h2 className="section-title mt-1">{t("Уншилтын түүх")}</h2>
              </div>
              <span className="chip num">{history.length} {t("бичлэг")}</span>
            </div>
            {lastPage > 0 && (
              <nav className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-2 text-xs" aria-label={t("Уншилтын түүх")}>
                <button className="btn" aria-label={t("Өмнөх хуудас")} disabled={!page} onClick={() => setPageIndex(page - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <span aria-live="polite">{t("Хуудас")} {page + 1} / {lastPage + 1}</span>
                <button className="btn" aria-label={t("Дараагийн хуудас")} disabled={page >= lastPage} onClick={() => setPageIndex(page + 1)}>
                  <ChevronRight size={16} />
                </button>
              </nav>
            )}
            <div key={String(selected) + "-" + page} className="max-h-[520px] overflow-auto">
              <table className="soft-table">
                <thead>
                  <tr>
                    {[
                      t("Хүлээн авсан цаг"),
                      t("Төхөөрөмжийн цаг"),
                      t("Нийлүүлэх °C"),
                      t("Буцах °C"),
                      t("Дулаан кВт·ц"),
                      t("Урсгал м³"),
                      t("Батарей В"),
                      "RSSI",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="num font-semibold">{fmtTime(r.time)}</td>
                      <td className="num muted">{fmtTime(r.device_time)}</td>
                      <td className="num">{val(r.supply_temp_c)}</td>
                      <td className="num">{val(r.return_temp_c)}</td>
                      <td className="num">{val(r.accumulated_heat_kwh)}</td>
                      <td className="num">{val(r.accumulated_flow_m3)}</td>
                      <td className="num">{val(r.battery_v)}</td>
                      <td className="num">{val(r.rssi)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {loadingRows && (
                <p className="muted p-5 text-center text-xs">{t("Ачаалж байна...")}</p>
              )}
              {historyError && (
                <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm">
                  {t("Мэдээлэл татахад алдаа гарлаа")}
                  {rows.length > 0 && t("Сүүлд авсан өгөгдлийг харуулж байна")}
                  <button className="btn" onClick={() => setRevision((value) => value + 1)}>{t("Дахин оролдох")}</button>
                </div>
              )}
              {!rows.length && !loadingRows && !historyError && (
                <p className="muted p-8 text-center text-xs">{t("Мэдээлэл ирээгүй")}</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
