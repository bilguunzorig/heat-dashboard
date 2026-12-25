"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Mail, ShieldCheck, Trash2, UserPlus, UsersRound } from "lucide-react"; // Icons.
import {
  createAdminUser, // POST /users/.
  deleteAdminUser, // DELETE /users/{id}/.
  getAdminUsers, // List users.
  updateAdminUser, // PATCH /users/{id}/.
  fmtTime, // Format dates.
  type AdminUser, // User type.
} from "@/lib/api";
import { useSystem } from "@/lib/system";
import { useI18n } from "@/lib/i18n";

export default function UsersClient() {
  const { t } = useI18n();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const { user: current } = useSystem();
  const me = current.email || current.username;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [asStaff, setAsStaff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getAdminUsers()
      .then((list) => { if (active) setUsers(list); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : String(e)); });
    return () => { active = false; };
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNote("");
    setError("");
    try {
      const added = await createAdminUser(email.trim(), password, asStaff);
      setEmail("");
      setPassword("");
      setAsStaff(false);
      setNote(t("Хэрэглэгч үүслээ"));
      setUsers((users) => [...(users ?? []), added]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggle(user: AdminUser) {
    setError("");
    setNote("");
    setBusy(true);
    try {
      const updated = await updateAdminUser(user.id, { is_staff: !user.is_staff });
      setUsers((prev) => prev?.map((u) => (u.id === updated.id ? updated : u)) ?? null);
      setNote(
        updated.is_staff ? t("Админ эрх олголоо") : t("Админ эрхийг хаслаа")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(user: AdminUser) {
    setError("");
    setNote("");
    const name = user.email || user.username;
    if (!window.confirm(`${t("Энэ хэрэглэгчийг устгах уу?")}\n${name}`)) return;
    setBusy(true);
    try {
      await deleteAdminUser(user.id);
      setUsers((prev) => prev?.filter((u) => u.id !== user.id) ?? null);
      setNote(t("Хэрэглэгч устгагдлаа"));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const stats = {
    total: users?.length ?? 0,
    staff: users?.filter((u) => u.is_staff).length ?? 0,
    active: users?.filter((u) => u.is_active).length ?? 0,
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t("Эрхийн удирдлага")}</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
            {t("Хэрэглэгчид")}
          </h1>
          <p className="mt-2 text-[13px] text-[var(--muted-foreground)]">
            {t("Хэрэглэгчийн эрх, админ томилолт")}
          </p>
        </div>
        <span className="chip">
          <UsersRound size={13} /> {stats.total} {t("эрхтэй")}
        </span>
      </div>

      {(error || note) && (
        <div
          className={`panel p-3 text-[13px] ${
            error ? "text-[var(--dashboard-alert)]" : "text-[var(--dashboard-status-ok)]"
          }`}
        >
          <span className="flex items-center gap-2">
            {error ? <AlertTriangle size={15} /> : <Check size={15} />}
            {error || note}
          </span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          [t("Нийт хэрэглэгч"), stats.total],
          [t("Админууд"), stats.staff],
          [t("Идэвхтэй"), stats.active],
        ].map(([label, value]) => (
          <div key={label} className="metric-card">
            <p className="text-[12px] text-[var(--muted-foreground)]">{label}</p>
            <p className="num mt-2 text-2xl font-bold leading-none">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--surface-border)] px-5 py-4">
            <div>
              <p className="eyebrow">{t("Хэрэглэгчийн жагсаалт")}</p>
              <h2 className="section-title mt-1">{t("Бүртгэлтэй хэрэглэгчид")}</h2>
            </div>
            <span className="chip">{users?.length ?? 0}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="soft-table users-table">
              <thead>
                <tr>
                  <th>{t("Имэйл")}</th>
                  <th>{t("Эрх")}</th>
                  <th>{t("Төлөв")}</th>
                  <th>{t("Бүртгэсэн")}</th>
                  <th>{t("Үйлдэл")}</th>
                </tr>
              </thead>
              <tbody>
                {(users ?? []).map((user) => {
                  const isMe = user.email === me || user.username === me;
                  return (
                    <tr key={user.id}>
                      <td className="font-semibold">{user.email || user.username}</td>
                      <td>
                        <span className={`chip ${user.is_staff ? "text-[var(--dashboard-accent)]" : ""}`}>
                          <ShieldCheck size={12} />
                          {user.is_staff ? t("Админ") : t("Хэрэглэгч")}
                        </span>
                      </td>
                      <td className={user.is_active ? "text-status-ok" : "muted"}>
                        {user.is_active ? t("Идэвхтэй") : t("Идэвхгүй")}
                      </td>
                      <td className="muted num" data-label={t("Бүртгэсэн")}>{fmtTime(user.date_joined).slice(0, 10)}</td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isMe || busy}
                            onClick={() => toggle(user)}
                            className="glass-button !px-2.5 !py-1 !text-[11px]"
                            title={isMe ? t("Өөрийн эрхийг өөрчлөх боломжгүй") : ""}
                          >
                            {user.is_staff ? t("Админ бус болгох") : t("Админ болгох")}
                          </button>
                          <button
                            type="button"
                            disabled={isMe || busy}
                            onClick={() => remove(user)}
                            className="glass-button !px-2.5 !py-1 !text-[11px]"
                            style={{ color: "var(--dashboard-alert)" }}
                            title={isMe ? t("Өөрийгөө устгах боломжгүй") : t("Устгах")}
                          >
                            <Trash2 size={12} />
                            {t("Устгах")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!users && !error && (
                  <tr>
                    <td colSpan={5} className="muted py-8 text-center">
                      {t("Ачаалж байна...")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel h-fit p-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="metric-icon">
              <UserPlus size={17} />
            </div>
            <div>
              <p className="eyebrow">{t("Хэрэглэгч нэмэх")}</p>
              <h2 className="section-title mt-1">{t("Шинэ хэрэглэгч")}</h2>
            </div>
          </div>

          <form onSubmit={onCreate} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t("Имэйл")}
              <span className="relative">
                <Mail size={15} className="muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="field"
                />
              </span>
            </label>
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
              {t("Нууц үг")}
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Нууц үгээ оруулна уу")}
                className="field !pl-3"
              />
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-[var(--surface-border)] bg-[var(--surface-highlight)] px-3 py-2.5 text-[13px] font-semibold">
              <input
                type="checkbox"
                checked={asStaff}
                onChange={(e) => setAsStaff(e.target.checked)}
                className="h-4 w-4 accent-[var(--dashboard-accent)]"
              />
              {t("Админ эрхээр үүсгэх")}
            </label>
            <button type="submit" disabled={busy || !users} className="primary-button w-full">
              {busy ? t("Түр хүлээнэ үү...") : t("Хэрэглэгч үүсгэх")}
              <UserPlus size={15} />
            </button>
          </form>
          <p className="muted mt-4 text-[11px] leading-relaxed">
            {t("Шинээр үүсгэсэн админ зөвхөн энэ системийг удирдах эрхтэй; гадны тохиргоог өөрчлөхгүй.")}
          </p>
        </section>
      </div>
    </div>
  );
}
