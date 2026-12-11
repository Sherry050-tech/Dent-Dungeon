// features/settings/hooks.ts
// If your F7 already has a hook for clinic settings, keep it and just reuse useClinicFormat().
"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatTime,
} from "@/lib/format";
import { getClinicSettings } from "./api";

export function useClinicSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: getClinicSettings,
    staleTime: 5 * 60_000, // settings rarely change
  });
}

// Formatters bound to the CLINIC's time zone and currency (not the browser's).
export function useClinicFormat() {
  const { data } = useClinicSettings();
  const tz = data?.preferences.timezone ?? "Asia/Karachi";
  const currency = data?.preferences.currency ?? "PKR";
  return {
    tz,
    currency,
    date: (iso: string) => formatDate(iso, tz),
    time: (iso: string) => formatTime(iso, tz),
    dateTime: (iso: string) => formatDateTime(iso, tz),
    money: (value: string | number) => formatMoney(value, currency),
  };
}
