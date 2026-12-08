// features/settings/working-hours-card.tsx
// Seven rows, Open/Closed switch, two time inputs when open. Saves all 7 days every time.
"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/form-feedback";
import { cn } from "@/lib/utils";
import { SettingsCard } from "./settings-card";
import { useSaveSettings } from "./use-save-settings";
import type { DayHours, Weekday, WorkingHours } from "@/types/api";

const DAYS: { key: Weekday; label: string }[] = [
  { key: "mon", label: "Monday" },
  { key: "tue", label: "Tuesday" },
  { key: "wed", label: "Wednesday" },
  { key: "thu", label: "Thursday" },
  { key: "fri", label: "Friday" },
  { key: "sat", label: "Saturday" },
  { key: "sun", label: "Sunday" },
];

export function WorkingHoursCard({ hours, canEdit }: { hours: WorkingHours; canEdit: boolean }) {
  const [draft, setDraft] = useState<WorkingHours>(() => structuredClone(hours));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const save = useSaveSettings({ onFields: setErrors, onBanner: setBanner });

  const dirty = JSON.stringify(draft) !== JSON.stringify(hours);

  function setDay(day: Weekday, value: DayHours) {
    setDraft((d) => ({ ...d, [day]: value }));
    setLocalError(null);
  }

  function copyMonday() {
    const mon = draft.mon;
    setDraft(Object.fromEntries(DAYS.map((d) => [d.key, mon ? ([...mon] as [string, string]) : null])) as WorkingHours);
    setLocalError(null);
  }

  function submit() {
    for (const d of DAYS) {
      const h = draft[d.key];
      if (h && (!h[0] || !h[1] || h[1] <= h[0])) {
        setLocalError(`${d.label}: closing time must be after opening time`);
        return;
      }
    }
    setLocalError(null);
    save.mutate({ preferences: { working_hours: draft } }); // all 7 days, the server replaces the schedule
  }

  const err = localError ?? errors["preferences.working_hours"];

  return (
    <SettingsCard
      title="Working hours"
      description="Booking only offers times inside these hours."
      canEdit={canEdit}
      dirty={dirty}
      saving={save.isPending}
      banner={banner}
      onSubmit={submit}
    >
      <ul className="divide-y divide-border">
        {DAYS.map(({ key, label }) => {
          const h = draft[key];
          const open = h !== null;
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <span className="w-24 text-sm font-medium">{label}</span>
              <button
                type="button"
                role="switch"
                aria-checked={open}
                aria-label={`${label} open`}
                onClick={() => setDay(key, open ? null : ["09:00", "17:00"])}
                className={cn(
                  "relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                  open ? "bg-primary" : "bg-muted-foreground/30"
                )}
              >
                <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all", open ? "left-[22px]" : "left-0.5")} />
              </button>
              {open ? (
                <div className="flex items-center gap-2 text-sm">
                  <input
                    type="time"
                    aria-label={`${label} opens`}
                    value={h[0]}
                    onChange={(e) => setDay(key, [e.target.value, h[1]])}
                    className="h-9 rounded-md border border-input bg-background px-2 disabled:opacity-50"
                  />
                  <span className="text-muted-foreground">to</span>
                  <input
                    type="time"
                    aria-label={`${label} closes`}
                    value={h[1]}
                    onChange={(e) => setDay(key, [h[0], e.target.value])}
                    className="h-9 rounded-md border border-input bg-background px-2 disabled:opacity-50"
                  />
                </div>
              ) : (
                <span className="text-sm text-muted-foreground">Closed</span>
              )}
            </li>
          );
        })}
      </ul>
      <FieldError message={err} />
      {canEdit && (
        <Button type="button" variant="outline" size="sm" onClick={copyMonday}>
          <Copy className="mr-2 h-4 w-4" aria-hidden="true" /> Copy Monday to all days
        </Button>
      )}
    </SettingsCard>
  );
}
Test-Path apps/web/lib/mocks-dashboard.ts