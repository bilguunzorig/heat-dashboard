"use client";

import { useEffect, useSyncExternalStore } from "react";

const key = "heat-dashboard-color-mode";
const event = "heat-dashboard-theme-change";

function subscribe(update: () => void) {
  window.addEventListener(event, update);
  return () => window.removeEventListener(event, update);
}

function isDark() {
  return document.documentElement.classList.contains("dark");
}

function apply(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  window.dispatchEvent(new Event(event));
}

function toggleTheme() {
  const next = !isDark();
  apply(next);
  try { localStorage.setItem(key, next ? "dark" : "light"); } catch {}
}

export function useTheme() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  useEffect(() => {
    try { apply(localStorage.getItem(key) === "dark"); } catch {}
  }, []);
  return { dark, toggleTheme };
}
