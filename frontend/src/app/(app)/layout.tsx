"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Activity, LogOut, Moon, Sun } from "lucide-react";
import {
  getCurrentUser,
  type CurrentUser,
  getSystemStatus,
  logout,
  type SystemStatus,
} from "@/lib/api";
import { LanguageSelect, useI18n } from "@/lib/i18n";
import { navigation as nav, matchesRoute } from "@/lib/navigation";
import { SystemContext, syncHealth } from "@/lib/system";
import { useTheme } from "@/hooks/use-theme";
import "./navigation.css";

const NAV_GROUPS = ["Хяналт", "Удирдлага", "Тусламж"];

export default function AppLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [identityError, setIdentityError] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const isStaff = user?.is_staff ?? null;
  const userIdentity = user?.email || user?.username || "";
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const { dark: darkMode, toggleTheme } = useTheme();

  useEffect(() => {
    let active = true;
    let timer: number;
    const refresh = async () => {
      const snapshot = await getSystemStatus().catch(() => null);
      if (!active) return;
      setStatus(snapshot);
      setCheckedAt(Date.now());
      timer = window.setTimeout(refresh, 30000);
    };
    getCurrentUser()
      .then((current) => {
        if (active) {
          setUser(current);
          void refresh();
        }
      })
      .catch(() => { if (active) setIdentityError(true); });
    return () => { active = false; window.clearTimeout(timer); };
  }, []);

  const count = status?.devices ?? null;
  const health = syncHealth(status, checkedAt);
  const syncText = {
    active: "Синк идэвхтэй", off: "Синк зогссон", failed: "Синк амжилтгүй",
    unknown: "Төлөв тодорхойгүй", waiting: "Синк хүлээж байна", late: "Синк хоцорсон",
    partial: "Синк дутуу",
  }[health];
  const currentPage = nav.find((item) => matchesRoute(pathname, item.href));

  useEffect(() => {
    if (isStaff === false && currentPage?.staff) {
      router.replace("/dashboard");
    }
  }, [isStaff, currentPage, router]);

  useEffect(() => {
    if (!user) return;
    const link = document.querySelector<HTMLElement>(".navigation-mobile [aria-current='page']");
    const tabs = link?.parentElement;
    if (!link || !tabs) return;
    const reveal = () => {
      if (!tabs.clientWidth) return;
      const left = link.offsetLeft;
      const right = left + link.offsetWidth;
      if (left < tabs.scrollLeft || right > tabs.scrollLeft + tabs.clientWidth) {
        tabs.scrollLeft = left - (tabs.clientWidth - link.offsetWidth) / 2;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(tabs);
    observer.observe(link);
    return () => observer.disconnect();
  }, [pathname, user]);

  const visibleNav = nav.filter((item) => !item.staff || isStaff === true);
  const groups = NAV_GROUPS.map((group) => ({
    title: group,
    items: visibleNav.filter((item) => item.group === group),
  })).filter((group) => group.items.length > 0);
  const openToAll = !currentPage?.staff;
  const routePending = isStaff === null || (!isStaff && !openToAll);
  const initial = userIdentity.trim().charAt(0).toUpperCase() || (isStaff ? "A" : "H");

  if (identityError) {
    return <main className="m-auto p-6 text-center" role="alert">
      <p>{t("Мэдээлэл татахад алдаа гарлаа")}</p>
      <button className="btn mt-4" onClick={() => window.location.reload()}>{t("Дахин оролдох")}</button>
    </main>;
  }

  if (!user || routePending) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="orb-scene h-40 w-40">
          <div className="orb-ring" />
          <div className="orb-ring" />
          <div className="orb-core">
            <Activity size={22} className="text-white" />
          </div>
        </div>
      </main>
    );
  }

  const navLinks = () =>
    groups.map((group) => (
      <div key={group.title} className="sidebar-group">
        <p className="sidebar-label">{t(group.title)}</p>
        <nav className="flex flex-col gap-1" aria-label={t(group.title)}>
          {group.items.map(({ href, label, icon: Icon }) => {
            const active = matchesRoute(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                data-active={active}
                className="navigation-tab"
              >
                <Icon size={18} strokeWidth={2} aria-hidden="true" />
                <span>{t(label)}</span>
                {count !== null && href === "/devices" && (
                  <span className="navigation-count">{count}</span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    ));

  return (
    <div className="app-shell">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--card)] focus:p-3">
        {t("Үндсэн агуулга руу")}
      </a>

      <aside className="app-sidebar">
        <div className="sidebar-inner">
          <Link href="/dashboard" className="sidebar-brand" aria-label="Heat Meter System">
            <Image src="/images/heat-mark.svg" width={38} height={38} alt="" />
            <span>
              <strong>Heat Meter</strong>
              <small>{t("Телеметрийн систем")}</small>
            </span>
          </Link>

          <div className="sidebar-nav">{navLinks()}</div>

          <div className="sidebar-footer">
            <div className="rail-sync" data-state={health} role="status">
              <Activity size={16} aria-hidden="true" />
              <span>{t(syncText)}</span>
            </div>
            <div className="sidebar-user">
              <div className="navigation-avatar" aria-hidden="true">{initial}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold leading-tight">
                  {isStaff ? t("Админ") : t("Хэрэглэгч")}
                </p>
                <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                  {userIdentity || "—"}
                </p>
              </div>
            </div>

            <div className="sidebar-tools">
              <LanguageSelect />
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={darkMode ? t("Гэрэлтэй горимд шилжих") : t("Харанхуй горимд шилжих")}
                title={darkMode ? t("Гэрэлтэй горим") : t("Харанхуй горим")}
                className="navigation-control"
              >
                {darkMode ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  router.push("/login");
                }}
                aria-label={t("Гарах")}
                title={t("Гарах")}
                className="navigation-control"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <header className="app-mobile-bar">
        <div className="mobile-bar">
          <Link href="/dashboard" className="heat-brand" aria-label="Heat Meter System">
            <Image src="/images/heat-mark.svg" width={32} height={32} alt="" />
            <span>Heat Meter</span>
          </Link>
          <div className="navigation-tools">
            <LanguageSelect compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? t("Гэрэлтэй горимд шилжих") : t("Харанхуй горимд шилжих")}
              className="navigation-control"
            >
              {darkMode ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <div className="navigation-avatar" title={userIdentity}>{initial}</div>
            <button
              type="button"
              onClick={() => {
                logout();
                router.push("/login");
              }}
              aria-label={t("Гарах")}
              title={t("Гарах")}
              className="navigation-control"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
        <nav className="navigation-mobile flex gap-2 overflow-x-auto" aria-label="Mobile">
          {visibleNav.map(({ href, label, icon: Icon }) => {
            const active = matchesRoute(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                data-active={active}
                className="navigation-tab shrink-0"
              >
                <Icon size={17} aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="app-main">
        {currentPage && currentPage.href !== "/dashboard" && (
          <nav aria-label="Breadcrumb" className="mu mb-4 hidden flex-wrap items-center gap-2 text-xs md:flex">
            <Link href="/dashboard">Heat Meter</Link>
            <span aria-hidden="true">/</span>
            <span>{t(currentPage.group)}</span>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-semibold text-[var(--foreground)]">{t(currentPage.label)}</span>
          </nav>
        )}
        <SystemContext.Provider value={{ user, status, checkedAt }}>{children}</SystemContext.Provider>
      </main>
    </div>
  );
}
