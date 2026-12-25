// features/files/api.ts
import { api, apiBlob } from "@/lib/api";
import * as mocks from "@/lib/mocks-files";
import type {
  DocumentFilters,
  ImageFilters,
  Paginated,
  PatientDocument,
  PatientImage,
  UpdateImageInput,
  UploadDocumentInput,
  UploadImageInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

function qs(obj: Record<string, string | number | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

// ---------- documents ----------

export function listDocuments(patientId: string, f: DocumentFilters = {}): Promise<Paginated<PatientDocument>> {
  if (USE_MOCKS) return mocks.mockListDocuments(patientId, f);
  return api<Paginated<PatientDocument>>(
    `/patients/${patientId}/documents${qs({ type: f.type, page: f.page, limit: f.limit })}`
  );
}

export function uploadDocument(patientId: string, input: UploadDocumentInput): Promise<PatientDocument> {
  if (USE_MOCKS) return mocks.mockUploadDocument(patientId, input);
  const body = new FormData();
  body.append("file", input.file);
  body.append("type", input.type);
  body.append("title", input.title);
  return api<PatientDocument>(`/patients/${patientId}/documents`, { method: "POST", body });
}

export async function downloadDocument(doc: PatientDocument): Promise<{ blob: Blob; filename: string }> {
  if (USE_MOCKS) return mocks.mockDocumentFile(doc.id);
  const blob = await apiBlob(`/documents/${doc.id}/download`);
  return { blob, filename: doc.original_filename || doc.title };
}

export function deleteDocument(id: string): Promise<void> {
  if (USE_MOCKS) return mocks.mockDeleteDocument(id);
  return api<void>(`/documents/${id}`, { method: "DELETE" });
}

// ---------- images ----------

export function listImages(patientId: string, f: ImageFilters = {}): Promise<Paginated<PatientImage>> {
  if (USE_MOCKS) return mocks.mockListImages(patientId, f);
  return api<Paginated<PatientImage>>(
    `/patients/${patientId}/images${qs({ image_type: f.image_type, tooth_number: f.tooth_number, page: f.page, limit: f.limit })}`
  );
}

export function uploadImage(patientId: string, input: UploadImageInput): Promise<PatientImage> {
  if (USE_MOCKS) return mocks.mockUploadImage(patientId, input);
  const body = new FormData();
  body.append("file", input.file);
  body.append("image_type", input.image_type);
  for (const t of input.tooth_numbers) body.append("tooth_numbers[]", String(t));
  if (input.tooth_case_id) body.append("tooth_case_id", input.tooth_case_id);
  if (input.taken_at) body.append("taken_at", input.taken_at);
  if (input.notes) body.append("notes", input.notes);
  return api<PatientImage>(`/patients/${patientId}/images`, { method: "POST", body });
}

export function fetchImageBlob(id: string): Promise<Blob> {
  if (USE_MOCKS) return mocks.mockImageFile(id);
  return apiBlob(`/images/${id}/file`);
}

export function updateImage(id: string, patch: UpdateImageInput): Promise<PatientImage> {
  if (USE_MOCKS) return mocks.mockUpdateImage(id, patch);
  return api<PatientImage>(`/images/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function deleteImage(id: string): Promise<void> {
  if (USE_MOCKS) return mocks.mockDeleteImage(id);
  return api<void>(`/images/${id}`, { method: "DELETE" });
}
