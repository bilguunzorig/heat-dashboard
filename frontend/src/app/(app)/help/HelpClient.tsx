"use client";

import { Cpu, LifeBuoy, Mail, Moon, RefreshCw, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";

export default function HelpPage() {
  const { t } = useI18n();

  const topics = [
    {
      icon: Cpu,
      title: t("Тоолуур бүртгэл"),
      text: t("Төхөөрөмж хуудаснаас DevEUI, тоолуурын хаяг, сүүлийн уншилт болон уншилтын түүхийг харж болно."),
    },
    {
      icon: RefreshCw,
      title: t("Автомат синк"),
      text: t("Уншилт автоматаар татагдаж, давхардсан мөрүүд алгасагдан дотоод санд хадгалагдана."),
    },
    {
      icon: Moon,
      title: t("Горим солих"),
      text: t("Дээд самбар дээрх сар/нар товчийг дарж гэрэлтэй, харанхуй горимын хооронд шилжинэ. Сонголт хадгалагдана."),
    },
    {
      icon: ShieldCheck,
      title: t("Эрх болон аюулгүй байдал"),
      text: t("Админ эрхтэй хэрэглэгч л хэрэглэгчийн эрхийг өөрчилнө"),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="eyebrow">{t("Help center")}</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
          {t("Тусламж")}
        </h1>
        <p className="mt-1.5 text-[13px] text-[var(--muted-foreground)]">
          {t("Системийг ашиглах талаарх түгээмэл асуултууд")}
        </p>
      </div>

      <section className="panel flex flex-wrap items-center gap-5 p-6">
        <LifeBuoy size={24} className="shrink-0 text-[var(--muted-foreground)]" />
        <div className="min-w-[220px] flex-1">
          <h2 className="text-base font-semibold">{t("Юу мэдэх хэрэгтэй вэ?")}</h2>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted-foreground)]">
            {t("Хяналтын самбар, тоолуурын бүртгэл, автомат синк талаарх гол мэдээллийг энд багтаалаа.")}
          </p>
        </div>
        <span className="chip">{t("Систем идэвхтэй")}</span>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        {topics.map(({ icon: Icon, title, text }) => (
          <article key={title} className="panel p-5">
            <span className="metric-icon"><Icon size={16} /></span>
            <h3 className="section-title mt-3">{title}</h3>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted-foreground)]">
              {text}
            </p>
          </article>
        ))}
      </div>

      <section className="panel flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <p className="text-[13px] text-[var(--muted-foreground)]">{t("Support")}</p>
          <p className="mt-1.5 text-sm font-semibold">
            {t("Нэмэлт тусламж хэрэгтэй юу?")}
          </p>
          <p className="mt-1 text-[12px] text-[var(--muted-foreground)]">
            {t("Системийн администратортой холбогдоно уу.")}
          </p>
        </div>
        <a href="mailto:support@heat-dashboard.mn" className="primary-button">
          <Mail size={16} /> {t("Имэйл илгээх")}
        </a>
      </section>
    </div>
  );
}
