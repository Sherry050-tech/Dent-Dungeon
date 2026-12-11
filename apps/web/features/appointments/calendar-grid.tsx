// features/appointments/calendar-grid.tsx
// A simple, dependency-free day/week grid. Times are positioned using the CLINIC's time zone.
"use client";

import { addDaysKey, dateKeyInTz, hhmm, mondayOf, minutesIntoDay, weekdayKeyOf } from "@/lib/tz";
import { formatDateOnly } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EVENT_CLASSES } from "./utils";
import type { Appointment } from "@/types/api";

const HOUR_PX = 56;
const DAY_NAMES: Record<string, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun",
};

type Placed = { appt: Appointment; start: number; end: number; lane: number };

function placeEvents(appts: Appointment[], tz: string): { items: Placed[]; lanes: number } {
  const sorted = [...appts].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const laneEnds: number[] = [];
  const items: Placed[] = sorted.map((appt) => {
    const start = minutesIntoDay(appt.start_time, tz);
    const end = Math.max(start + 15, minutesIntoDay(appt.end_time, tz) || start + 15);
    let lane = laneEnds.findIndex((e) => e <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    return { appt, start, end, lane };
  });
  return { items, lanes: Math.max(1, laneEnds.length) };
}

export function CalendarGrid({
  view,
  anchor,
  appointments,
  tz,
  startHour,
  endHour,
  slotMin,
  todayKey,
  onSlotClick,
  onEventClick,
}: {
  view: "day" | "week";
  anchor: string;
  appointments: Appointment[];
  tz: string;
  startHour: number;
  endHour: number;
  slotMin: number;
  todayKey: string;
  onSlotClick: (dateKey: string, time: string) => void;
  onEventClick: (appointment: Appointment) => void;
}) {
  const days =
    view === "day"
      ? [anchor]
      : Array.from({ length: 7 }, (_, i) => addDaysKey(mondayOf(anchor), i));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = hours.length * HOUR_PX;

  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-sm">
      <div className={cn("min-w-[640px]", view === "day" && "min-w-0")}>
        {/* Day headers */}
        <div className="flex border-b border-border">
          <div className="w-14 shrink-0" />
          {days.map((day) => (
            <div
              key={day}
              className={cn(
                "flex-1 border-l border-border px-2 py-2 text-center text-sm",
                day === todayKey && "bg-secondary font-semibold text-secondary-foreground"
              )}
            >
              <div className="text-xs text-muted-foreground">{DAY_NAMES[weekdayKeyOf(day)]}</div>
              {formatDateOnly(day).replace(/ \d{4}$/, "")}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="flex">
          <div className="w-14 shrink-0" style={{ height }}>
            {hours.map((h) => (
              <div
                key={h}
                className="pr-2 text-right text-xs text-muted-foreground tabular-nums"
                style={{ height: HOUR_PX }}
              >
                {hhmm(h * 60)}
              </div>
            ))}
          </div>

          {days.map((day) => {
            const dayAppts = appointments.filter((a) => dateKeyInTz(a.start_time, tz) === day);
            const { items, lanes } = placeEvents(dayAppts, tz);
            return (
              <div
                key={day}
                className="relative flex-1 cursor-pointer border-l border-border"
                style={{
                  height,
                  backgroundImage:
                    "linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
                  backgroundSize: `100% ${HOUR_PX}px`,
                }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const minutes =
                    startHour * 60 +
                    Math.floor(((e.clientY - rect.top) / HOUR_PX) * (60 / slotMin)) * slotMin;
                  onSlotClick(day, hhmm(Math.max(startHour * 60, minutes)));
                }}
              >
                {items.map(({ appt, start, end, lane }) => {
                  const top = ((Math.max(start, startHour * 60) - startHour * 60) / 60) * HOUR_PX;
                  const h = Math.max(((Math.min(end, endHour * 60) - Math.max(start, startHour * 60)) / 60) * HOUR_PX, 22);
                  return (
                    <button
                      key={appt.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEventClick(appt);
                      }}
                      className={cn(
                        "absolute overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-left text-xs shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        EVENT_CLASSES[appt.status]
                      )}
                      style={{
                        top,
                        height: h - 2,
                        left: `${(lane / lanes) * 100}%`,
                        width: `calc(${100 / lanes}% - 2px)`,
                      }}
                      aria-label={`${appt.patient.first_name} ${appt.patient.last_name}, ${appt.status.replace("_", " ")}`}
                    >
                      <span className="block truncate font-medium">
                        {appt.patient.first_name} {appt.patient.last_name}
                      </span>
                      {appt.reason && h > 36 && (
                        <span className="block truncate opacity-80">{appt.reason}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}