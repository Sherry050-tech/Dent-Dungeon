// features/appointments/today-list.tsx
// The front desk's main screen: today's appointments in time order with one-click status buttons.
"use client";

import Link from "next/link";
import { CalendarX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { canEditAppointment } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { STATUS_ACTIONS, canCancel, useChangeStatus } from "./utils";
import type { Appointment } from "@/types/api";

export function TodayList({
  appointments,
  onOpen,
  onBook,
}: {
  appointments: Appointment[];
  onOpen: (appointment: Appointment) => void;
  onBook: () => void;
}) {
  const { user } = useAuth();
  const { time } = useClinicFormat();
  const change = useChangeStatus();
  const now = Date.now();

  if (appointments.length === 0) {
    return (
      <EmptyState
        icon={CalendarX}
        title="Nothing booked for today"
        description="Appointments for today will appear here."
        action={<Button onClick={onBook}>Book appointment</Button>}
      />
    );
  }

  return (
    <ul className="space-y-2">
      {appointments.map((a) => {
        const current =
          a.status === "in_progress" ||
          (new Date(a.start_time).getTime() <= now &&
            new Date(a.end_time).getTime() > now &&
            (a.status === "scheduled" || a.status === "confirmed"));
        const editable = canEditAppointment(user, a);
        const actions = editable ? STATUS_ACTIONS[a.status] : [];

        return (
          <li
            key={a.id}
            className={cn(
              "flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm sm:flex-row sm:items-center",
              current ? "border-primary ring-1 ring-primary" : "border-border"
            )}
          >
            <button
              type="button"
              onClick={() => onOpen(a)}
              className="flex min-w-0 flex-1 items-center gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="w-24 shrink-0 text-sm font-medium tabular-nums">
                {time(a.start_time)} – {time(a.end_time)}
              </div>
              <div className="min-w-0">
                <p
                  className={cn(
                    "truncate font-medium",
                    (a.status === "cancelled" || a.status === "no_show") && "line-through opacity-70"
                  )}
                >
                  {a.patient.first_name} {a.patient.last_name}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  Dr {a.doctor.first_name} {a.doctor.last_name}
                  {a.reason ? ` · ${a.reason}` : ""}
                </p>
              </div>
            </button>

            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <StatusBadge status={a.status} />
              {actions.map((act) => (
                <Button
                  key={act.to}
                  size="sm"
                  variant={act.primary ? "default" : "outline"}
                  disabled={change.isPending}
                  onClick={() => change.mutate({ id: a.id, status: act.to })}
                >
                  {act.label}
                </Button>
              ))}
              {editable && canCancel(a.status) && (
                <Button size="sm" variant="ghost" onClick={() => onOpen(a)}>
                  Cancel
                </Button>
              )}
              <Button asChild size="sm" variant="ghost">
                <Link href={`/patients/${a.patient.id}`}>Profile</Link>
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}