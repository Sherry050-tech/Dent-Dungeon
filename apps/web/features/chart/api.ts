// features/chart/api.ts
import { api } from "@/lib/api";
import * as mocks from "@/lib/mocks-chart";
import type {
  ChartTooth,
  CreateChartEntryInput,
  CreateToothCaseInput,
  DentalChartEntry,
  ToothCase,
  ToothCaseDetail,
  ToothCaseFilters,
  UpdateToothCaseInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

// The contract says "a list" for a few of these. Accept a plain array or a { items } envelope.
const unwrap = <T,>(r: T[] | { items?: T[]; teeth?: T[] }): T[] =>
  Array.isArray(r) ? r : (r.items ?? r.teeth ?? []);

export function getDentalChart(patientId: string): Promise<ChartTooth[]> {
  if (USE_MOCKS) return mocks.mockGetChart(patientId);
  return api<ChartTooth[] | { items: ChartTooth[] }>(`/patients/${patientId}/dental-chart`).then(unwrap);
}

export function getChartHistory(patientId: string, tooth?: number): Promise<DentalChartEntry[]> {
  if (USE_MOCKS) return mocks.mockChartHistory(patientId, tooth);
  const qs = tooth ? `?tooth_number=${tooth}` : "";
  return api<DentalChartEntry[] | { items: DentalChartEntry[] }>(
    `/patients/${patientId}/dental-chart/history${qs}`
  ).then(unwrap);
}

export function addChartEntry(patientId: string, input: CreateChartEntryInput): Promise<DentalChartEntry> {
  if (USE_MOCKS) return mocks.mockAddEntry(patientId, input);
  return api<DentalChartEntry>(`/patients/${patientId}/dental-chart/entries`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listToothCases(patientId: string, f: ToothCaseFilters = {}): Promise<ToothCase[]> {
  if (USE_MOCKS) return mocks.mockListCases(patientId, f);
  const qs = new URLSearchParams();
  if (f.tooth_number) qs.set("tooth_number", String(f.tooth_number));
  if (f.status) qs.set("status", f.status);
  const q = qs.toString();
  return api<ToothCase[] | { items: ToothCase[] }>(`/patients/${patientId}/tooth-cases${q ? `?${q}` : ""}`).then(unwrap);
}

export function createToothCase(patientId: string, input: CreateToothCaseInput): Promise<ToothCase> {
  if (USE_MOCKS) return mocks.mockCreateCase(patientId, input);
  return api<ToothCase>(`/patients/${patientId}/tooth-cases`, { method: "POST", body: JSON.stringify(input) });
}

export function getToothCase(patientId: string, caseId: string): Promise<ToothCaseDetail> {
  if (USE_MOCKS) return mocks.mockGetCase(patientId, caseId);
  return api<ToothCaseDetail>(`/patients/${patientId}/tooth-cases/${caseId}`);
}

export function updateToothCase(patientId: string, caseId: string, patch: UpdateToothCaseInput): Promise<ToothCase> {
  if (USE_MOCKS) return mocks.mockUpdateCase(patientId, caseId, patch);
  return api<ToothCase>(`/patients/${patientId}/tooth-cases/${caseId}`, { method: "PATCH", body: JSON.stringify(patch) });
}
