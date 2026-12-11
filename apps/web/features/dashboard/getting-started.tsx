// features/dashboard/getting-started.tsx  (admins only, built from real data)
"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicSettings } from "@/features/settings/hooks";
import { listStaff } from "@/features/users/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export function GettingStarted() {
  const { user } = useAuth();
  const admin = can(user, "staff.manage");
  const settings = useClinicSettings();
  const staff = useQuery({
    queryKey: queryKeys.staff({ page: 1, limit: 1 }),
    queryFn: () => listStaff({ page: 1, limit: 1 }),
    enabled: admin,
  });

  if (!admin || settings.isPending || staff.isPending) return null;

  const clinic = settings.data?.clinic;
  const items = [
    {
      label: "Add your clinic details",
      hint: "Address and phone number",
      href: "/settings",
      done: !!(clinic?.address || clinic?.phone),
    },
    {
      label: "Set your working hours",
      hint: "So booking only offers open times",
      href: "/settings",
      done: false,
      untracked: true,
    },
    {
      label: "Add your team (optional)",
      hint: "Doctors and reception staff",
      href: "/settings/staff",
      done: (staff.data?.total ?? 0) > 1,
    },
  ];

  const tracked = items.filter((i) => !i.untracked);
  if (tracked.every((i) => i.done)) return null;

  return (
    <section className="mb-6 rounded-xl border border-border bg-card p-5 shadow-sm" aria-label="Getting started">
      <h2 className="text-sm font-semibold">Getting started</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">A few quick steps to set up your clinic.</p>
      <ul className="mt-3 divide-y divide-border">
        {items.map((i) => (
          <li key={i.label}>
            <Link href={i.href} className="flex items-center gap-3 py-3 hover:bg-muted/50">
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                  i.done ? "border-[#16A34A] bg-[#DCFCE7] text-[#15803D]" : "border-border"
                )}
              >
                {i.done && <Check className="h-3.5 w-3.5" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm font-medium", i.done && "text-muted-foreground line-through")}>{i.label}</span>
                <span className="block text-xs text-muted-foreground">{i.hint}</span>
              </span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
