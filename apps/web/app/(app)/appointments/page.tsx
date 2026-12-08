// app/(app)/appointments/page.tsx
"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/features/auth/auth-provider";
import { getPatient } from "@/features/patients/api";
import { useClinicSettings } from "@/features/settings/hooks";
import { listDoctors } from "@/features/users/api";
import { listAppointments } from "@/features/appointments/api";
import { AppointmentDetailsSheet } from "@/features/appointments/details-sheet";
import { BookingDialog, type BookingInitial } from "@/features/appointments/booking-dialog";
import { CalendarGrid } from "@/features/appointments/calendar-grid";
import { TodayList } from "@/features/appointments/today-list";
import { formatDateOnly } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import {
  addDaysKey,
  dateKeyInTz,
  mondayOf,
  startOfDayUtc,
  timeToMinutes,
} from "@/lib/tz";
import { cn } from "@/lib/utils";
import type { Appointment } from "@/types/api";

type View = "calendar" | "today";
type CalView = "day" | "week";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-border bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            o.value === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AppointmentsScreen() {
  const { user } = useAuth();
  const params = useSearchParams();
  const settings = useClinicSettings();
  const tz = settings.data?.preferences.timezone ?? "Asia/Karachi";
  const slotMin = settings.data?.preferences.default_slot_min ?? 30;
  const todayKey = dateKeyInTz(new Date(), tz);

  const isPhone = typeof window !== "undefined" && window.innerWidth < 768;
  const [view, setView] = useState<View>(
    user?.role === "receptionist" || isPhone ? "today" : "calendar"
  );
  const [calView, setCalView] = useState<CalView>(isPhone ? "day" : "week");
  const [anchor, setAnchor] = useState(todayKey);
  const [doctorFilter, setDoctorFilter] = useState(user?.role === "doctor" ? user.id : "all");

  const [bookingOpen, setBookingOpen] = useState(!!params.get("patient"));
  const [bookingInitial, setBookingInitial] = useState<BookingInitial | undefined>();
  const [reschedule, setReschedule] = useState<Appointment | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // "Book appointment" from a patient profile: /appointments?patient=<id>
  const preselectId = params.get("patient");
  const preselect = useQuery({
    queryKey: queryKeys.patient(preselectId ?? ""),
    queryFn: () => getPatient(preselectId!),
    enabled: !!preselectId,
  });
  const preselected: BookingInitial | undefined =
    preselectId && preselect.data
      ? {
          patient: {
            id: preselect.data.id,
            first_name: preselect.data.first_name,
            last_name: preselect.data.last_name,
            patient_number: preselect.data.patient_number,
          },
        }
      : undefined;

  const doctors = useQuery({ queryKey: queryKeys.doctors, queryFn: listDoctors });
  const doctorId = doctorFilter === "all" ? undefined : doctorFilter;

  // Calendar range (clinic zone)
  const firstDay = calView === "day" ? anchor : mondayOf(anchor);
  const lastDay = calView === "day" ? anchor : addDaysKey(firstDay, 6);
  const calFilters = {
    from: startOfDayUtc(firstDay, tz).toISOString(),
    to: startOfDayUtc(addDaysKey(lastDay, 1), tz).toISOString(),
    doctor_id: doctorId,
    limit: 500,
  };
  const calendar = useQuery({
    queryKey: queryKeys.appointments({ ...calFilters, scope: "calendar" }),
    queryFn: () => listAppointments(calFilters),
    enabled: view === "calendar",
    placeholderData: keepPreviousData,
  });

  const todayFilters = {
    from: startOfDayUtc(todayKey, tz).toISOString(),
    to: startOfDayUtc(addDaysKey(todayKey, 1), tz).toISOString(),
    doctor_id: doctorId,
    limit: 500,
  };
  const today = useQuery({
    queryKey: queryKeys.appointments({ ...todayFilters, scope: "today" }),
    queryFn: () => listAppointments(todayFilters),
    enabled: view === "today",
  });

  const all = [...(calendar.data?.items ?? []), ...(today.data?.items ?? [])];
  const selected = selectedId ? all.find((a) => a.id === selectedId) ?? null : null;

  // Visible hours: the clinic's working hours, widened to include any appointment
  const hoursList = Object.values(settings.data?.preferences.working_hours ?? {}).filter(
    (h): h is [string, string] => !!h
  );
  let startHour = hoursList.length ? Math.floor(Math.min(...hoursList.map((h) => timeToMinutes(h[0]))) / 60) : 8;
  let endHour = hoursList.length ? Math.ceil(Math.max(...hoursList.map((h) => timeToMinutes(h[1]))) / 60) : 20;
  for (const a of calendar.data?.items ?? []) {
    const s = new Date(a.start_time);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hour12: false }).format(s)) % 24;
    startHour = Math.min(startHour, hour);
    endHour = Math.max(endHour, hour + 2);
  }
  endHour = Math.min(24, endHour);

  function openBooking(initial?: BookingInitial) {
    setReschedule(null);
    setBookingInitial(initial);
    setBookingOpen(true);
  }

  const step = calView === "day" ? 1 : 7;
  const rangeLabel =
    calView === "day" ? formatDateOnly(anchor) : `${formatDateOnly(firstDay)} – ${formatDateOnly(lastDay)}`;
  const activeQuery = view === "calendar" ? calendar : today;

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle="Book, move and manage the day's schedule."
        actions={
          <Button onClick={() => openBooking()}>
            <CalendarPlus aria-hidden="true" />
            Book appointment
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "calendar", label: "Calendar" },
            { value: "today", label: "Today" },
          ]}
        />

        {view === "calendar" && (
          <>
            <Segmented
              label="Calendar range"
              value={calView}
              onChange={setCalView}
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
              ]}
            />
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" aria-label="Previous" onClick={() => setAnchor(addDaysKey(anchor, -step))}>
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="outline" onClick={() => setAnchor(todayKey)}>
                Today
              </Button>
              <Button variant="outline" size="icon" aria-label="Next" onClick={() => setAnchor(addDaysKey(anchor, step))}>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="text-sm font-medium tabular-nums">{rangeLabel}</p>
          </>
        )}

        <div className="ml-auto w-full sm:w-56">
          <Select value={doctorFilter} onValueChange={setDoctorFilter}>
            <SelectTrigger className="w-full" aria-label="Filter by dentist">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Everyone</SelectItem>
              {(doctors.data?.items ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  Dr {d.first_name} {d.last_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {activeQuery.isPending ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading appointments">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : activeQuery.isError ? (
        <ErrorState message={activeQuery.error.message} onRetry={() => activeQuery.refetch()} />
      ) : view === "calendar" ? (
        <CalendarGrid
          view={calView}
          anchor={anchor}
          appointments={calendar.data!.items}
          tz={tz}
          startHour={startHour}
          endHour={endHour}
          slotMin={slotMin}
          todayKey={todayKey}
          onSlotClick={(date, time) => openBooking({ date, time, doctorId })}
          onEventClick={(a) => setSelectedId(a.id)}
        />
      ) : (
        <TodayList
          appointments={today.data!.items}
          onOpen={(a) => setSelectedId(a.id)}
          onBook={() => openBooking()}
        />
      )}

      <BookingDialog
        open={bookingOpen}
        onOpenChange={(open) => {
          setBookingOpen(open);
          if (!open) setReschedule(null);
        }}
        appointment={reschedule ?? undefined}
        initial={reschedule ? undefined : bookingInitial ?? preselected}
      />

      <AppointmentDetailsSheet
        appointment={selected}
        onClose={() => setSelectedId(null)}
        onReschedule={(a) => {
          setSelectedId(null);
          setReschedule(a);
          setBookingOpen(true);
        }}
      />
    </>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <AppointmentsScreen />
    </Suspense>
  );
}