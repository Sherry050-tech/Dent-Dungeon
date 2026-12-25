// features/chart/hooks.ts
// ONE data hook for the chart. The 2D grid uses it now; the 3D jaw (F17) must use the same one,
// so the two views can never disagree.
"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getChartHistory, getDentalChart } from "./api";
import { queryKeys } from "@/lib/query-keys";
import type { ChartTooth } from "@/types/api";

export function useDentalChart(patientId: string) {
  const q = useQuery({
    queryKey: queryKeys.dentalChart(patientId),
    queryFn: () => getDentalChart(patientId),
  });
  const byTooth = new Map<number, ChartTooth>((q.data ?? []).map((t) => [t.tooth_number, t]));
  return { ...q, byTooth };
}

export function useToothHistory(patientId: string, tooth: number | null) {
  return useQuery({
    queryKey: queryKeys.chartHistory(patientId, tooth ?? undefined),
    queryFn: () => getChartHistory(patientId, tooth ?? undefined),
    enabled: tooth !== null,
  });
}

// After any chart or case change: refresh the grid, every history list and the cases.
export function useInvalidateChart(patientId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["dental-chart", patientId] });
    void qc.invalidateQueries({ queryKey: ["chart-history", patientId] });
    void qc.invalidateQueries({ queryKey: ["tooth-cases", patientId] });
    void qc.invalidateQueries({ queryKey: ["tooth-case", patientId] });
  };
}
