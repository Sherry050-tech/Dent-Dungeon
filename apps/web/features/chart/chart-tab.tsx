// features/chart/chart-tab.tsx  (the "Dental chart" tab on the patient profile)
"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicFormat } from "@/features/settings/hooks";
import { queryKeys } from "@/lib/query-keys";
import { listToothCases } from "./api";
import { CaseStatusBadge } from "./case-status";
import { ChartGrid, ChartLegend } from "./chart-grid";
import { useDentalChart } from "./hooks";
import { ToothPanel } from "./tooth-panel";

// initialTooth lets a link (for example an AI source chip) open the chart with a tooth already selected.
export function ChartTab({ patientId, initialTooth = null }: { patientId: string; initialTooth?: number | null }) {
  const fmt = useClinicFormat();
  const [tooth, setTooth] = useState<number | null>(initialTooth);
  const chart = useDentalChart(patientId);
  const cases = useQuery({
    queryKey: queryKeys.toothCases(patientId),
    queryFn: () => listToothCases(patientId),
  });

  if (chart.isPending) return <Skeleton className="h-72 w-full" />;
  if (chart.isError) return <ErrorState message={chart.error.message} onRetry={() => chart.refetch()} />;

  return (
    <div className="space-y-5">
      <div>
        <ChartGrid data={chart.byTooth} selected={tooth} onSelect={setTooth} />
        <div className="mt-3"><ChartLegend /></div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5 shadow-sm" aria-label="Tooth cases">
        <h2 className="mb-3 text-sm font-semibold">Cases</h2>
        {cases.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : (cases.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No cases yet. Select a tooth and choose Start a case to group a multi-visit problem in one place.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {cases.data!.map((c) => (
              <li key={c.id}>
                <Link href={`/patients/${patientId}/cases/${c.id}`} className="flex items-center justify-between gap-3 py-3 hover:bg-muted/40">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block text-xs text-muted-foreground">Tooth {c.tooth_number} · started {fmt.date(c.created_at)}</span>
                  </span>
                  <CaseStatusBadge status={c.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ToothPanel patientId={patientId} tooth={tooth} onClose={() => setTooth(null)} />
    </div>
  );
}
