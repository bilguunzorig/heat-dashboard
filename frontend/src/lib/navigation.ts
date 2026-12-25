import { Bell, Cpu, LayoutDashboard, LifeBuoy, UsersRound } from "lucide-react";

// One route list controls navigation, breadcrumbs and staff-only access.
export const navigation = [
  { href: "/dashboard", label: "Хяналтын самбар", icon: LayoutDashboard, group: "Хяналт", staff: false },
  { href: "/devices", label: "Төхөөрөмж", icon: Cpu, group: "Удирдлага", staff: true },
  { href: "/alerts", label: "Мэдэгдэл", icon: Bell, group: "Хяналт", staff: false },
  { href: "/users", label: "Хэрэглэгчид", icon: UsersRound, group: "Удирдлага", staff: true },
  { href: "/help", label: "Тусламж", icon: LifeBuoy, group: "Тусламж", staff: false },
];

export function matchesRoute(pathname: string, href: string) { // Include detail pages.
  return pathname === href || pathname.startsWith(`${href}/`);
}
