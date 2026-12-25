import { useRef, useState } from "react";
import { Check, ChevronDown, Radio, Search, X } from "lucide-react";
import { fmtTime, type Device } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { matchesMeter } from "@/lib/system";

type Props = {
  devices: Device[];
  current?: Device;
  label: (meter: Device) => string;
  onChoose: (id: number) => void;
  loading: boolean;
};

export default function MeterPicker({ devices, current, label, onChoose, loading }: Props) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const matches = open ? devices.filter((device) => matchesMeter(device, query)) : [];

  function choose(id: number) {
    onChoose(id);
    dialog.current?.close();
  }

  return (
    <>
      <button
        className="meter-picker" type="button" aria-haspopup="dialog"
        aria-label={t("Тоолуур сонгох") + (current ? " · " + label(current) : "")}
        disabled={!devices.length}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
          input.current?.focus();
        }}
      >
        <Radio size={19} aria-hidden="true" />
        <span>{current ? label(current) : t(loading ? "Ачаалж байна..." : "Мэдээлэл ирээгүй")}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog} className="meter-dialog" aria-labelledby="meter-picker-title"
        onClose={() => { setOpen(false); setQuery(""); }}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
      >
        <div>
          <header>
            <h2 id="meter-picker-title">{t("Тоолуур сонгох")}</h2>
            <button type="button" aria-label={t("Хаах")} onClick={() => dialog.current?.close()}><X size={20} /></button>
          </header>
          <label>
            <Search size={17} aria-hidden="true" />
            <input
              type="search" ref={input} value={query} autoComplete="off"
              placeholder={t("Нэр, хаяг эсвэл DevEUI")} aria-label={t("Тоолуур хайх")}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (matches.length === 1) choose(matches[0].id);
                }
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  dialog.current?.querySelector<HTMLButtonElement>("li button")?.focus();
                }
              }}
            />
            <span role="status">{matches.length} / {devices.length}</span>
          </label>
          <ul key={query}>
            {matches.map((meter) => (
              <li key={meter.id}>
                <button
                  type="button" aria-pressed={current?.id === meter.id}
                  onClick={() => choose(meter.id)}
                  onKeyDown={(event) => {
                    const row = event.currentTarget.parentElement;
                    if (!row || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
                    event.preventDefault();
                    const next = event.key === "ArrowUp" ? row.previousElementSibling : row.nextElementSibling;
                    if (next) next.querySelector("button")?.focus();
                    else if (event.key === "ArrowUp") input.current?.focus();
                  }}
                >
                  <span>
                    <strong>{label(meter)}</strong>
                    <small>{meter.meter_address && meter.name && meter.name + " · "}{meter.dev_eui}</small>
                  </span>
                  <span className="text-right">
                    <strong>{meter.latest?.supply_temp_c != null ? meter.latest.supply_temp_c + " °C" : "—"}</strong>
                    <small>{fmtTime(meter.latest?.time).slice(5, 16) || "—"}</small>
                  </span>
                  {current?.id === meter.id && <Check size={17} aria-hidden="true" />}
                </button>
              </li>
            ))}
            {!matches.length && <li className="p-6 text-center text-sm">{t("Олдсонгүй")}</li>}
          </ul>
        </div>
      </dialog>
    </>
  );
}
