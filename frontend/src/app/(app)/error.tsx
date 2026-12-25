"use client";

import { useI18n } from "@/lib/i18n";

export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n(); // Keep recovery text in the chosen language.
  return (
    <section role="alert" className="card mx-auto max-w-lg space-y-4 py-10 text-center">
      <h1 className="text-xl font-semibold">{t("Хуудсыг ачаалж чадсангүй")}</h1>
      <p className="mu text-sm">{t("Дахин оролдоно уу.")}</p>
      <button type="button" className="btn" onClick={reset}>{t("Дахин оролдох")}</button>
    </section>
  );
}
