// features/chart/chart-grid.tsx  (F15: the 32-tooth grid, standard chart layout, works at 375 px)
"use client";

import { cn } from "@/lib/utils";
import { ADULT_QUADRANTS } from "@/features/treatments/tooth";
import { CONDITION_ORDER, CONDITION_STYLES, UNTOUCHED } from "./conditions";
import { ToothIcon } from "./tooth-icon";
import type { ChartTooth } from "@/types/api";

function Cell({
  tooth,
  data,
  selected,
  onSelect,
}: {
  tooth: number;
  data: ChartTooth | undefined;
  selected: boolean;
  onSelect: (tooth: number) => void;
}) {
  const style = data?.condition ? CONDITION_STYLES[data.condition] : null;
  const color = style?.color ?? UNTOUCHED.color;
  const label = `Tooth ${tooth}: ${style ? style.label : "no findings yet"}`;
  return (
    <button
      type="button"
      onClick={() => onSelect(tooth)}
      aria-label={label}
      aria-pressed={selected}
      title={label}
      className={cn(
        "flex w-[calc((100%-7*0.125rem)/8)] min-w-0 flex-col items-center gap-0.5 rounded-md border p-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-1",
        selected ? "border-primary bg-primary/10" : "border-transparent hover:bg-muted"
      )}
    >
      <ToothIcon
        tooth={tooth}
        fills={{
          B: color, L: color, M: color, D: color, O: color, I: color,
        }}
        dashed={style?.dashed}
        className="w-full max-w-9"
      />
      <span className="text-[10px] font-medium leading-none tabular-nums sm:text-xs">{tooth}</span>
      <span
        className="h-3 text-[9px] font-semibold leading-3 sm:text-[10px]"
        style={{ color: style ? "#334155" : "transparent" }}
        aria-hidden="true"
      >
        {style?.code ?? "."}
      </span>
    </button>
  );
}

function Row({
  teeth,
  data,
  selected,
  onSelect,
}: {
  teeth: number[];
  data: Map<number, ChartTooth>;
  selected: number | null;
  onSelect: (t: number) => void;
}) {
  return (
    <div className="flex flex-1 gap-0.5">
      {teeth.map((n) => (
        <Cell key={n} tooth={n} data={data.get(n)} selected={selected === n} onSelect={onSelect} />
      ))}
    </div>
  );
}

export function ChartGrid({
  data,
  selected,
  onSelect,
}: {
  data: Map<number, ChartTooth>;
  selected: number | null;
  onSelect: (tooth: number) => void;
}) {
  const q = ADULT_QUADRANTS;
  return (
    <div className="rounded-xl border border-border bg-card p-2 shadow-sm sm:p-4">
      <p className="mb-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Upper</p>
      <div className="flex gap-2 sm:gap-4">
        <Row teeth={q.upperRight.teeth} data={data} selected={selected} onSelect={onSelect} />
        <div className="w-px self-stretch bg-border" aria-hidden="true" />
        <Row teeth={q.upperLeft.teeth} data={data} selected={selected} onSelect={onSelect} />
      </div>
      <div className="my-2 h-px bg-border" aria-hidden="true" />
      <div className="flex gap-2 sm:gap-4">
        <Row teeth={q.lowerRight.teeth} data={data} selected={selected} onSelect={onSelect} />
        <div className="w-px self-stretch bg-border" aria-hidden="true" />
        <Row teeth={q.lowerLeft.teeth} data={data} selected={selected} onSelect={onSelect} />
      </div>
      <p className="mt-1 text-center text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Lower</p>
      <p className="mt-0.5 flex justify-between text-[10px] text-muted-foreground">
        <span>Patient&apos;s right</span>
        <span>Patient&apos;s left</span>
      </p>
    </div>
  );
}

export function ChartLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs" aria-label="Legend">
      {CONDITION_ORDER.map((c) => {
        const s = CONDITION_STYLES[c];
        return (
          <li key={c} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block h-3.5 w-3.5 rounded-sm border border-slate-400"
              style={{ background: s.color, borderStyle: s.dashed ? "dashed" : "solid" }}
            />
            <span className="font-semibold tabular-nums">{s.code}</span>
            <span className="text-muted-foreground">{s.label}</span>
          </li>
        );
      })}
    </ul>
  );
}
