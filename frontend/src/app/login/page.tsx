"use client";

import Image from "next/image";
import { useTheme } from "@/hooks/use-theme";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import MongoliaEarth from "@/components/MongoliaEarth";
import { login, register } from "@/lib/api";
import { LanguageSelect, useI18n } from "@/lib/i18n";

type AuthMode = "login" | "register";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { dark, toggleTheme } = useTheme();
  const [visible, setVisible] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError(t("Имэйл болон нууц үгээ оруулна уу."));
      return;
    }
    if (mode === "register" && password !== confirmPassword) {
      setError(t("Нууц үгүүд таарахгүй байна."));
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        await register(email.trim(), password);
      } else {
        await login(email.trim(), password);
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof TypeError ? t("Backend-тэй холбогдож чадсангүй") : err instanceof Error ? t(err.message) : t("Алдаа гарлаа."));
    } finally {
      setBusy(false);
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setVisible(false);
    setError("");
    setPassword("");
    setConfirmPassword("");
  }

  return (
    <main className="login-page relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-5 sm:px-6">
      <div className="pointer-events-none absolute -left-32 top-10 h-[420px] w-[420px] rounded-full bg-[var(--glow-a)] blur-[90px]" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-[420px] w-[420px] rounded-full bg-[var(--glow-b)] blur-[90px]" />

      <div className="login-grid relative grid w-full max-w-[510px] min-w-0 items-center gap-5 lg:max-w-[1180px] lg:grid-cols-[minmax(412px,1fr)_minmax(0,1.43fr)] lg:items-stretch">
        <section className="panel login-glass flex min-w-0 flex-col p-5 sm:p-8">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold tracking-tight">
              <Image src="/images/heat-mark.svg" width={34} height={34} alt="" />
              Heat Meter
            </div>
            <div className="flex items-center gap-2">
              <LanguageSelect />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={dark ? t("Гэрэлтэй горимд шилжих") : t("Харанхуй горимд шилжих")}
                className="glass-button !h-9 !w-9 !px-0"
              >
                {dark ? <Sun size={15} /> : <Moon size={15} />}
              </button>
            </div>
          </div>

          <div className="mb-6">
            <p className="eyebrow">{t("Тоолуурын системд нэвтрэх")}</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              {mode === "login" ? t("Нэвтрэх") : t("Бүртгэл үүсгэх")}
            </h1>
            <p className="mt-2 text-[13px] text-[var(--muted-foreground)]">
              {mode === "login"
                ? t("Бүртгэлдээ нэвтэрч үргэлжлүүлнэ үү")
                : t("Имэйлээр энгийн хэрэглэгчийн бүртгэл үүсгэнэ")}
            </p>
          </div>

          <div className="mb-6 flex border-b border-[var(--border)]" role="tablist" aria-label={t("Нэвтрэх")}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => changeMode("login")}
              className={`-mb-px mr-6 border-b-2 pb-3 text-[13px] font-semibold transition-colors ${
                mode === "login"
                  ? "border-[var(--primary)] text-[var(--foreground)]"
                  : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              {t("Нэвтрэх")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => changeMode("register")}
              className={`-mb-px border-b-2 pb-3 text-[13px] font-semibold transition-colors ${
                mode === "register"
                  ? "border-[var(--primary)] text-[var(--foreground)]"
                  : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              {t("Бүртгүүлэх")}
            </button>
          </div>

          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {mode === "login" ? t("Имэйл эсвэл нэвтрэх нэр") : t("Имэйл")}
              <span className="relative">
                <Mail
                  aria-hidden="true"
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                />
                <input
                  type={mode === "register" ? "email" : "text"}
                  autoComplete={mode === "login" ? "username" : "email"}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    mode === "login" ? t("name@example.com эсвэл admin") : t("name@example.com")
                  }
                  className="field"
                />
              </span>
            </label>

            <div className="flex flex-col gap-1.5 text-[13px] font-semibold">
              <label htmlFor="password">{t("Нууц үг")}</label>
              <span className="relative">
                <LockKeyhole
                  aria-hidden="true"
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                />
                <input
                  id="password"
                  type={visible ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("Нууц үгээ оруулна уу")}
                  className="field !pr-12"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setVisible(!visible)}
                  aria-label={t(visible ? "Нууц үг нуух" : "Нууц үг харах")}
                >
                  {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </div>

            {mode === "register" && (
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                {t("Нууц үг давтах")}
                <span className="relative">
                  <LockKeyhole
                    aria-hidden="true"
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                  />
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={t("Нууц үгээ дахин оруулна уу")}
                    className="field"
                  />
                </span>
              </label>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-[var(--destructive)] bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)] px-3 py-2 text-[13px] text-[var(--destructive)]"
              >
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="primary-button mt-1 w-full !py-2.5">
              {busy
                ? t("Түр хүлээнэ үү...")
                : mode === "login"
                  ? t("Нэвтрэх")
                  : t("Бүртгэл үүсгэх")}
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2 border-t border-[var(--border)] pt-4 lg:mt-auto">
            <ShieldCheck aria-hidden="true" size={15} className="mt-0.5 shrink-0 text-[var(--dashboard-accent)]" />
            <p className="text-[11px] leading-relaxed text-[var(--muted-foreground)]">
              {mode === "login"
                ? t("Админ эрхтэй бол хэрэглэгчийн нэр эсвэл имэйлээр нэвтэрнэ үү.")
                : t("Шинээр бүртгүүлсэн хэрэглэгч админы эрх авахгүй.")}
            </p>
          </div>
        </section>

        <section className="panel relative hidden h-full min-h-[590px] overflow-hidden p-7 lg:flex lg:flex-col lg:justify-between sm:p-8">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_70%_25%,var(--glow-a),transparent_58%)]" />
          <div className="relative">
            <p className="eyebrow">{t("Телеметрийн самбар")}</p>
            <h2 className="mt-4 max-w-[560px] text-[clamp(1.5rem,2.1vw,2rem)] font-bold leading-tight tracking-tight">
              {t("Дулаан тоолуурын телеметрийн самбар")}
            </h2>
            <p className="mt-4 max-w-[520px] text-[14px] leading-relaxed text-[var(--muted-foreground)]">
              {t("Синк хийсэн уншилт, дохио, төхөөрөмжийн түүх.")}
            </p>
          </div>

          <div className="relative flex flex-1 items-center justify-center py-2">
            <MongoliaEarth className="login-earth" />
          </div>

          <div className="relative grid grid-cols-2 gap-3">
            <div className="panel-inset p-4">
              <p className="text-[12px] text-[var(--muted-foreground)]">
                {t("Системд нэвтэрсний дараа бүх тоолуур, график болон хэрэглэгчийн эрх нэг дор харагдана.")}
              </p>
            </div>
            <div className="panel-inset p-4">
              <p className="flex items-center gap-2 text-[12px] font-semibold text-[var(--dashboard-accent)]">
                <ShieldCheck size={15} />
                {t("Админ эрхтэй хэрэглэгч л хэрэглэгчийн эрхийг өөрчилнө")}
              </p>
            </div>
          </div>
        </section>
      </div>

    </main>
  );
}
