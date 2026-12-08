// features/treatments/api.ts
import { api } from "@/lib/api";
import * as mocks from "@/lib/mocks-treatments";
import type {
  CreateTreatmentInput,
  PatientTreatment,
  TreatmentStatus,
  UpdateTreatmentInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function listTreatments(
  patientId: string,
  status?: TreatmentStatus
): Promise<PatientTreatment[]> {
  if (USE_MOCKS) return mocks.mockListTreatments(patientId, status);
  const qs = new URLSearchParams({ limit: "100" });
  if (status) qs.set("status", status);
  return api<{ items: PatientTreatment[] } | PatientTreatment[]>(
    `/patients/${patientId}/treatments?${qs.toString()}`
  ).then((r) => (Array.isArray(r) ? r : r.items)); // the contract says "newest first"; accept a list or a paged envelope
}

export function createTreatment(
  patientId: string,
  input: CreateTreatmentInput
): Promise<PatientTreatment> {
  if (USE_MOCKS) return mocks.mockCreateTreatment(patientId, input);
  return api<PatientTreatment>(`/patients/${patientId}/treatments`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateTreatment(
  id: string,
  patch: UpdateTreatmentInput
): Promise<PatientTreatment> {
  if (USE_MOCKS) return mocks.mockUpdateTreatment(id, patch);
  return api<PatientTreatment>(`/treatments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function deleteTreatment(id: string): Promise<void> {
  if (USE_MOCKS) return mocks.mockDeleteTreatment(id);
  return api<void>(`/treatments/${id}`, { method: "DELETE" });
}