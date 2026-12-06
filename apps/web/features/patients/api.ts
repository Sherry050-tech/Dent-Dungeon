// features/patients/api.ts
// No trailing slashes in API paths: "/patients", never "/patients/".
import { api } from "@/lib/api";
import * as mocks from "@/lib/mocks-patients";
import type {
  CreatePatientInput,
  Paginated,
  Patient,
  PatientFilters,
  PatientListItem,
  PatientSummary,
  UpdatePatientInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function listPatients(
  filters: PatientFilters = {}
): Promise<Paginated<PatientListItem>> {
  if (USE_MOCKS) return mocks.mockListPatients(filters);
  const qs = new URLSearchParams();
  if (filters.search) qs.set("search", filters.search);
  if (filters.page) qs.set("page", String(filters.page));
  if (filters.limit) qs.set("limit", String(filters.limit));
  const query = qs.toString();
  return api<Paginated<PatientListItem>>(`/patients${query ? `?${query}` : ""}`);
}

export function createPatient(input: CreatePatientInput): Promise<Patient> {
  if (USE_MOCKS) return mocks.mockCreatePatient(input);
  return api<Patient>("/patients", { method: "POST", body: JSON.stringify(input) });
}

export function getPatient(id: string): Promise<Patient> {
  if (USE_MOCKS) return mocks.mockGetPatient(id);
  return api<Patient>(`/patients/${id}`);
}

export function updatePatient(id: string, patch: UpdatePatientInput): Promise<Patient> {
  if (USE_MOCKS) return mocks.mockUpdatePatient(id, patch);
  return api<Patient>(`/patients/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function deletePatient(id: string): Promise<void> {
  if (USE_MOCKS) return mocks.mockDeletePatient(id);
  return api<void>(`/patients/${id}`, { method: "DELETE" });
}

export function getPatientSummary(id: string): Promise<PatientSummary> {
  if (USE_MOCKS) return mocks.mockGetPatientSummary(id);
  return api<PatientSummary>(`/patients/${id}/summary`);
}
