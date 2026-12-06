// lib/query-keys.ts  (updated for Phase 2)
// All TanStack Query keys live here. After a mutation, invalidate the matching key.
import type { PatientFilters, StaffFilters } from "@/types/api";

export const queryKeys = {
  // Phase 1
  me: ["me"] as const,
  staff: (filters: StaffFilters = {}) => ["staff", filters] as const,
  staffAll: ["staff"] as const,
  doctors: ["doctors"] as const,
  settings: ["settings"] as const,

  // Phase 2: patients
  patients: (filters: PatientFilters = {}) => ["patients", filters] as const,
  patientsAll: ["patients"] as const, // invalidate to refresh every patient list
  patient: (id: string) => ["patient", id] as const, // also the prefix of the summary key
  patientSummary: (id: string) => ["patient", id, "summary"] as const,

  // Phase 2: later tasks
  catalog: (filters: object = {}) => ["catalog", filters] as const,
  catalogAll: ["catalog"] as const,
  appointments: (filters: object = {}) => ["appointments", filters] as const,
  appointmentsAll: ["appointments"] as const,
  availability: (doctorId: string, date: string, duration: number) =>
    ["availability", doctorId, date, duration] as const,
  treatments: (patientId: string) => ["treatments", patientId] as const,
  dashboard: ["dashboard"] as const,
  audit: (filters: object = {}) => ["audit", filters] as const,
};
