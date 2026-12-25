// components/layout/nav-config.ts
// Navigation lives in one place. The sidebar renders it, filtered by can().
import {
  CalendarDays,
  LayoutDashboard,
  Receipt,
  ScrollText,
  Settings,
  Stethoscope,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { can } from "@/lib/permissions";
import type { User } from "@/types/api";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean; // only active on this exact path (so /settings is not active on /settings/staff)
  visible?: (user: User) => boolean;
}

export const MAIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Patients", href: "/patients", icon: Users },
  { label: "Appointments", href: "/appointments", icon: CalendarDays },
  { label: "Treatments", href: "/treatment-catalog", icon: Stethoscope },
  { label: "Billing", href: "/billing", icon: Receipt, visible: (u) => can(u, "billing.manage") },
];

export const CLINIC_NAV: NavItem[] = [
  { label: "Clinic settings", href: "/settings", icon: Settings, exact: true },
  { label: "Staff", href: "/settings/staff", icon: UserCog, visible: (u) => can(u, "staff.manage") },
  { label: "Audit log", href: "/audit", icon: ScrollText, visible: (u) => can(u, "audit.view") },
];

export function isActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
