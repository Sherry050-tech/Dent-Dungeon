// app/(app)/dashboard/page.tsx  (real dashboard, replaces the temporary one)
"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Banknote, CalendarCheck, CalendarClock, CalendarDays, UserPlus, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/features/auth/auth-provider";
import { getDashboardSummary } from "@/features/dashboard/api";
import { GettingStarted } from "@/features/dashboard/getting-started";
import { useClinicFormat } from "@/features/settings/hooks";
import { queryKeys } from "@/lib/query-keys";

function greeting(tz: string): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(new Date())) % 24;
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function DashboardPage() {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const q = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: getDashboardSummary,
    refetchInterval: 60_000,
  });

  return (
    <div>
      <PageHeader
        title={`${greeting(fmt.tz)}${user ? `, ${user.first_name}` : ""}`}
        subtitle={new Intl.DateTimeFormat("en-GB", { timeZone: fmt.tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}
      />
      <GettingStarted />

      {q.isPending ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}
          </div>
          <Skeleton className="h-64" />
        </div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Today's appointments" value={q.data.today.appointments_total} icon={CalendarDays} />
            <StatCard label="Completed" value={q.data.today.appointments_completed} icon={CalendarCheck} noteTone="success" />
            <StatCard label="Remaining" value={q.data.today.appointments_remaining} icon={CalendarClock} />
            <StatCard label="New patients today" value={q.data.today.new_patients} icon={UserPlus} />
          </div>

          {/* F21: real money cards. The server sends null to doctors, so the cards are left out entirely (no dash). */}
          {q.data.revenue !== null && q.data.outstanding_balance !== null && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <StatCard label="Revenue today" value={fmt.money(q.data.revenue)} note="Payments received today" icon={Banknote} />
              <StatCard label="Outstanding balance" value={fmt.money(q.data.outstanding_balance)} note="Unpaid on issued invoices" icon={Wallet} />
            </div>
          )}

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-card p-5 shadow-sm lg:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Upcoming appointments</h2>
                <Link href="/appointments" className="text-sm text-primary hover:underline">Open calendar</Link>
              </div>
              {q.data.upcoming_appointments.length === 0 ? (
                <EmptyState icon={CalendarDays} title="No upcoming appointments" description="New bookings will show up here." className="border-0 py-8 shadow-none" />
              ) : (
                <ul className="divide-y divide-border">
                  {q.data.upcoming_appointments.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <div className="min-w-0">
                        <Link href={`/patients/${a.patient.id}`} className="font-medium hover:underline">
                          {a.patient.first_name} {a.patient.last_name}
                        </Link>
                        <p className="truncate text-muted-foreground">
                          {fmt.dateTime(a.start_time)} · Dr {a.doctor.first_name} {a.doctor.last_name}
                        </p>
                      </div>
                      <StatusBadge status={a.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold">Recent patients</h2>
              {q.data.recent_patients.length === 0 ? (
                <p className="text-sm text-muted-foreground">No patients yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {q.data.recent_patients.map((p) => (
                    <li key={p.id} className="py-2.5 text-sm">
                      <Link href={`/patients/${p.id}`} className="font-medium hover:underline">{p.first_name} {p.last_name}</Link>
                      <p className="text-xs text-muted-foreground">{p.patient_number} · added {fmt.date(p.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
