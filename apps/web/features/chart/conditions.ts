// features/chart/conditions.ts
// One palette for the whole chart: 2D now, the 3D jaw later (same hex values, same hook).
import { allowedSurfaces } from "@/features/treatments/tooth";
import type { DentalChartEntry, ToothCondition } from "@/types/api";

export interface ConditionStyle {
  label: string;
  code: string; // 2 letters shown on the tooth, so colour is never the only signal
  color: string; // fill
  text: string; // readable text colour on that fill
  dashed?: boolean;
}

export const CONDITION_STYLES: Record<ToothCondition, ConditionStyle> = {
  healthy: { label: "Healthy", code: "OK", color: "#FFFFFF", text: "#334155" },
  cavity: { label: "Cavity", code: "Ca", color: "#F59E0B", text: "#451A03" },
  filled: { label: "Filled", code: "Fi", color: "#3B82F6", text: "#FFFFFF" },
  crown: { label: "Crown", code: "Cr", color: "#8B5CF6", text: "#FFFFFF" },
  root_canal: { label: "Root canal", code: "RC", color: "#F97316", text: "#431407" },
  extracted: { label: "Extracted", code: "Ex", color: "#9CA3AF", text: "#111827" },
  missing: { label: "Missing", code: "Mi", color: "#D1D5DB", text: "#374151", dashed: true },
  implant: { label: "Implant", code: "Im", color: "#14B8A6", text: "#042F2E" },
  bridge: { label: "Bridge", code: "Br", color: "#0D9488", text: "#FFFFFF" },
  fractured: { label: "Fractured", code: "Fr", color: "#DC2626", text: "#FFFFFF" },
  impacted: { label: "Impacted", code: "Ip", color: "#F43F5E", text: "#FFFFFF", dashed: true },
  other: { label: "Other", code: "Ot", color: "#64748B", text: "#FFFFFF" },
};

export const CONDITION_ORDER = Object.keys(CONDITION_STYLES) as ToothCondition[];

export const UNTOUCHED = { color: "#FFFFFF", text: "#94A3B8" };

/**
 * Current condition per surface, worked out from one tooth's history (newest first).
 * A whole-tooth entry (surface null) applies to every surface until a newer surface entry replaces it.
 */
export function surfaceStates(
  tooth: number,
  history: DentalChartEntry[]
): { whole: ToothCondition | null; bySurface: Record<string, ToothCondition | null> } {
  const mine = history.filter((h) => h.tooth_number === tooth); // already newest first
  const whole = mine.find((h) => h.surface === null)?.condition ?? null;
  const wholeAt = mine.find((h) => h.surface === null)?.recorded_at ?? "";
  const bySurface: Record<string, ToothCondition | null> = {};
  for (const s of allowedSurfaces(tooth)) {
    const own = mine.find((h) => h.surface === s);
    bySurface[s] = own && own.recorded_at >= wholeAt ? own.condition : whole;
  }
  return { whole, bySurface };
}
