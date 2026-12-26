// lib/query-keys.ts  (Phase 1 to 4, complete)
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

  // Phase 3: dental chart and cases
  dentalChart: (patientId: string) => ["dental-chart", patientId] as const,
  chartHistory: (patientId: string, tooth?: number) =>
    ["chart-history", patientId, tooth ?? "all"] as const,
  toothCases: (patientId: string, filters: object = {}) =>
    ["tooth-cases", patientId, filters] as const,
  toothCase: (patientId: string, caseId: string) =>
    ["tooth-case", patientId, caseId] as const,

  // Phase 3: documents and images
  documents: (patientId: string, filters: object = {}) => ["documents", patientId, filters] as const,
  documentsAll: (patientId: string) => ["documents", patientId] as const,
  images: (patientId: string, filters: object = {}) => ["images", patientId, filters] as const,
  imagesAll: (patientId: string) => ["images", patientId] as const,
  // Phase 4: AI assistant
  aiConversations: (patientId: string) => ["ai", "conversations", patientId] as const,
  aiMessages: (conversationId: string) => ["ai", "messages", conversationId] as const,
  imageBlob: (imageId: string) => ["image-blob", imageId] as const,

  // Phase 3: billing
  invoices: (filters: object = {}) => ["invoices", filters] as const,
  invoicesAll: ["invoices"] as const,
  invoice: (id: string) => ["invoice", id] as const,
  unbilled: (patientId: string) => ["unbilled", patientId] as const,
};
