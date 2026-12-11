// features/treatments/tooth-picker.tsx
// Simple FDI chart: click a tooth to select it, click again to clear. Adult / baby toggle.
// Surfaces appear as toggle chips once a tooth is chosen (O only for back teeth, I only for front teeth).
"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  ADULT_QUADRANTS,
  BABY_QUADRANTS,
  allowedSurfaces,
  canonicalSurfaces,
  parseTooth,
} from "./tooth";

const SURFACE_NAMES: Record<string, string> = {
  M: "Mesial",
  O: "Occlusal",
  D: "Distal",
  B: "Buccal",
  L: "Lingual",
  I: "Incisal",
};

function Quadrant({
  label,
  teeth,
  selected,
  onPick,
}: {
  label: string;
  teeth: number[];
  selected: number | null;
  onPick: (n: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex justify-center gap-1">
      {teeth.map((n) => (
        <button
          key={n}
          type="button"
          aria-pressed={selected === n}
          aria-label={`Tooth ${n}`}
          onClick={() => onPick(n)}
          className={cn(
            "h-9 w-8 rounded-md border text-xs font-medium tabular-nums transition-colors sm:w-9",
            selected === n
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-card hover:bg-muted"
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

export function ToothPicker({
  tooth,
  surfaces,
  onChange,
  disabled,
}: {
  tooth: number | null;
  surfaces: string;
  onChange: (tooth: number | null, surfaces: string) => void;
  disabled?: boolean;
}) {
  const [baby, setBaby] = useState(() => (tooth ? !!parseTooth(tooth)?.baby : false));
  const q = baby ? BABY_QUADRANTS : ADULT_QUADRANTS;

  function pick(n: number) {
    if (disabled) return;
    if (n === tooth) return onChange(null, "");
    // keep only the surfaces that exist on the newly chosen tooth
    const ok = allowedSurfaces(n);
    onChange(n, canonicalSurfaces(surfaces.split("").filter((s) => ok.includes(s))));
  }

  function toggleSurface(s: string) {
    const set = new Set(surfaces.split(""));
    if (set.has(s)) set.delete(s);
    else set.add(s);
    onChange(tooth, canonicalSurfaces([...set]));
  }

  return (
    <div className={cn("space-y-3", disabled && "pointer-events-none opacity-60")}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">
          {tooth ? `Tooth ${tooth}${surfaces ? ` · ${surfaces}` : ""}` : "No specific tooth"}
        </p>
        <div className="inline-flex rounded-lg border border-border p-0.5 text-xs" role="group" aria-label="Tooth set">
          {[
            { v: false, l: "Adult" },
            { v: true, l: "Baby" },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              aria-pressed={baby === o.v}
              onClick={() => setBaby(o.v)}
              className={cn(
                "rounded-md px-2.5 py-1 font-medium",
                baby === o.v ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              )}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-muted/30 p-3">
        <div className="mx-auto w-max space-y-1">
          <div className="flex gap-3">
            <Quadrant label={q.upperRight.label} teeth={q.upperRight.teeth} selected={tooth} onPick={pick} />
            <Quadrant label={q.upperLeft.label} teeth={q.upperLeft.teeth} selected={tooth} onPick={pick} />
          </div>
          <div className="h-px bg-border" aria-hidden="true" />
          <div className="flex gap-3">
            <Quadrant label={q.lowerRight.label} teeth={q.lowerRight.teeth} selected={tooth} onPick={pick} />
            <Quadrant label={q.lowerLeft.label} teeth={q.lowerLeft.teeth} selected={tooth} onPick={pick} />
          </div>
        </div>
      </div>

      {tooth && (
        <div role="group" aria-label="Surfaces" className="flex flex-wrap gap-2">
          {allowedSurfaces(tooth).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={surfaces.includes(s)}
              title={SURFACE_NAMES[s]}
              onClick={() => toggleSurface(s)}
              className={cn(
                "h-8 min-w-8 rounded-md border px-2 text-xs font-semibold",
                surfaces.includes(s)
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:bg-muted"
              )}
            >
              {s}
              <span className="sr-only"> {SURFACE_NAMES[s]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
