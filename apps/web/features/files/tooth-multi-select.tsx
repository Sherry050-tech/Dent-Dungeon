// features/files/tooth-multi-select.tsx  (a lightweight "select teeth" mode of the chart grid)
"use client";

import { Button } from "@/components/ui/button";
import { ADULT_QUADRANTS } from "@/features/treatments/tooth";
import { cn } from "@/lib/utils";

export function ToothMultiSelect({
  value,
  onChange,
  disabled,
}: {
  value: number[];
  onChange: (teeth: number[]) => void;
  disabled?: boolean;
}) {
  const q = ADULT_QUADRANTS;
  const toggle = (n: number) =>
    onChange(value.includes(n) ? value.filter((x) => x !== n) : [...value, n].sort((a, b) => a - b));

  const row = (teeth: number[]) => (
    <div className="flex flex-1 gap-0.5">
      {teeth.map((n) => (
        <button
          key={n}
          type="button"
          disabled={disabled}
          aria-pressed={value.includes(n)}
          aria-label={`Tooth ${n}`}
          onClick={() => toggle(n)}
          className={cn(
            "h-7 min-w-0 flex-1 rounded border text-[10px] font-medium tabular-nums sm:text-xs",
            value.includes(n) ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
          )}
        >
          {n}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-2">
        <div className="flex gap-2">{row(q.upperRight.teeth)}{row(q.upperLeft.teeth)}</div>
        <div className="flex gap-2">{row(q.lowerRight.teeth)}{row(q.lowerLeft.teeth)}</div>
      </div>
      <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
        <span>{value.length === 0 ? "No tooth selected (whole mouth or general image)" : `Teeth: ${value.join(", ")}`}</span>
        {value.length > 0 && !disabled && (
          <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => onChange([])}>Clear</Button>
        )}
      </div>
    </div>
  );
}
