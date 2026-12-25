// lib/mocks-files.ts
// Fake documents and images (Part 4.3). Files live in memory as Blobs, so uploads, previews and
// downloads work in mock mode. Like the real server, the mock checks size AND the file's real bytes
// (a .exe renamed to .pdf is rejected).
import { ApiError } from "./api";
import { current, delay, fail, users } from "./mocks";
import { recordAudit } from "./mocks-audit";
import { patientsOf } from "./mocks-patients";
import { isValidTooth } from "@/features/treatments/tooth";
import type {
  DocumentFilters,
  DocumentType,
  ImageFilters,
  ImageType,
  Paginated,
  PatientDocument,
  PatientImage,
  UpdateImageInput,
  UploadDocumentInput,
  UploadImageInput,
} from "@/types/api";

const MB = 1024 * 1024;
type DocRec = PatientDocument & { clinic_id: string; blob: Blob; filename: string };
type ImgRec = PatientImage & { clinic_id: string; blob: Blob };
const docs = new Map<string, DocRec[]>();
const imgs = new Map<string, ImgRec[]>();
const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

const DOC_TYPES: DocumentType[] = ["consent_form", "prescription", "lab_report", "referral", "insurance", "other"];
const IMG_TYPES: ImageType[] = ["xray_periapical", "xray_bitewing", "xray_panoramic", "cbct", "intraoral_photo", "extraoral_photo", "other"];

function ref(id: string) {
  const u = users.find((x) => x.id === id);
  return u ? { id: u.id, first_name: u.first_name, last_name: u.last_name } : null;
}

function placeholderSvg(label: string, sub: string): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
<defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#6b7280"/><stop offset="1" stop-color="#111827"/></radialGradient></defs>
<rect width="640" height="420" fill="url(#g)"/>
<g fill="#e5e7eb" opacity=".85"><rect x="120" y="120" width="70" height="170" rx="30"/><rect x="215" y="100" width="70" height="190" rx="30"/><rect x="310" y="110" width="70" height="180" rx="30"/><rect x="405" y="125" width="70" height="165" rx="30"/></g>
<text x="24" y="40" fill="#f9fafb" font-family="sans-serif" font-size="22" font-weight="700">${label}</text>
<text x="24" y="66" fill="#d1d5db" font-family="sans-serif" font-size="15">${sub}</text></svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

function seed(clinicId: string) {
  if (docs.has(clinicId)) return;
  const d: DocRec[] = [];
  const i: ImgRec[] = [];
  if (clinicId === "clinic-1") {
    const pid = "clinic-1-p-1";
    d.push({
      id: "doc-1", clinic_id: clinicId, patient_id: pid, type: "consent_form", title: "Root canal consent",
      original_filename: "consent-root-canal.pdf", filename: "consent-root-canal.pdf", mime_type: "application/pdf", size_bytes: 182_400,
      uploaded_by: ref("u-3"), created_at: ago(5),
      blob: new Blob(["Mock document. In real mode this is the uploaded file."], { type: "text/plain" }),
    });
    const mk = (id: string, type: ImageType, teeth: number[], days: number, label: string): ImgRec => ({
      id, clinic_id: clinicId, patient_id: pid, tooth_case_id: null, image_type: type, tooth_numbers: teeth,
      taken_at: ago(days).slice(0, 10), notes: null, mime_type: "image/svg+xml", size_bytes: 54_000,
      uploaded_by: ref("u-2"), created_at: ago(days), blob: placeholderSvg(label, `Teeth ${teeth.join(", ") || "none"}`),
    });
    i.push(mk("img-1", "xray_periapical", [36], 3, "Periapical X-ray"));
    i.push(mk("img-2", "xray_bitewing", [36, 37], 40, "Bitewing X-ray"));
    i.push(mk("img-3", "xray_panoramic", [], 90, "Panoramic X-ray"));
  }
  docs.set(clinicId, d);
  imgs.set(clinicId, i);
}
const docsOf = (c: string) => (seed(c), docs.get(c)!);
const imgsOf = (c: string) => (seed(c), imgs.get(c)!);

function checkPatient(clinicId: string, patientId: string) {
  if (!patientsOf(clinicId).some((p) => p.id === patientId && !p.deleted_at)) {
    throw new ApiError(404, "NOT_FOUND", "Patient not found");
  }
}
const requireAdmin = (me: { role: string }) => {
  if (me.role !== "admin") throw new ApiError(403, "FORBIDDEN", "You do not have permission");
};
const requireImageWrite = (me: { role: string }) => {
  if (!(me.role === "admin" || me.role === "doctor")) throw new ApiError(403, "FORBIDDEN", "You do not have permission");
};

// Sniff the first bytes like the real server's magic-byte check.
async function sniff(file: File): Promise<"pdf" | "png" | "jpg" | "docx" | "dicom" | "unknown"> {
  const head = new Uint8Array(await file.slice(0, 132).arrayBuffer());
  const startsWith = (...b: number[]) => b.every((v, k) => head[k] === v);
  if (startsWith(0x25, 0x50, 0x44, 0x46)) return "pdf";
  if (startsWith(0x89, 0x50, 0x4e, 0x47)) return "png";
  if (startsWith(0xff, 0xd8, 0xff)) return "jpg";
  if (startsWith(0x50, 0x4b, 0x03, 0x04)) return "docx";
  if (head[128] === 0x44 && head[129] === 0x49 && head[130] === 0x43 && head[131] === 0x4d) return "dicom";
  return "unknown";
}
const extOf = (n: string) => n.split(".").pop()?.toLowerCase() ?? "";

async function validate(file: File, kind: "document" | "image") {
  const max = kind === "document" ? 10 * MB : 25 * MB;
  if (file.size > max) throw new ApiError(413, "FILE_TOO_LARGE", `File is larger than ${max / MB} MB`);
  const real = await sniff(file);
  const ext = extOf(file.name);
  const okReal = kind === "document" ? ["pdf", "png", "jpg", "docx"] : ["png", "jpg", "dicom"];
  const okExt = kind === "document" ? ["pdf", "jpg", "jpeg", "png", "docx"] : ["jpg", "jpeg", "png", "dcm", "dicom"];
  // .dcm files that lack the DICM preamble are tolerated in the mock (the plan treats DICOM as opaque).
  const dicomLoose = kind === "image" && (ext === "dcm" || ext === "dicom");
  if (!okExt.includes(ext) || (!dicomLoose && !okReal.includes(real))) {
    throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", "That file type is not allowed");
  }
}

const page = <T,>(items: T[], p = 1, l = 20): Paginated<T> => ({
  items: items.slice((p - 1) * l, p * l), total: items.length, page: p, limit: l,
});
/* eslint-disable @typescript-eslint/no-unused-vars */
function outDoc(r: DocRec): PatientDocument {
  const { clinic_id, blob, filename, ...rest } = r;
  return rest;
}
function outImg(r: ImgRec): PatientImage {
  const { clinic_id, blob, ...rest } = r;
  return rest;
}
/* eslint-enable @typescript-eslint/no-unused-vars */

// ---------- documents ----------

export async function mockListDocuments(patientId: string, f: DocumentFilters = {}): Promise<Paginated<PatientDocument>> {
  await delay();
  const me = current();
  checkPatient(me.clinic_id, patientId);
  const items = docsOf(me.clinic_id)
    .filter((d) => d.patient_id === patientId && (!f.type || d.type === f.type))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(outDoc);
  return page(items, f.page, f.limit);
}

export async function mockUploadDocument(patientId: string, input: UploadDocumentInput): Promise<PatientDocument> {
  await delay(500);
  const me = current(); // admin, doctor and receptionist may upload: every role
  checkPatient(me.clinic_id, patientId);
  const fields: Record<string, string> = {};
  if (!input.title.trim()) fields.title = "Enter a title";
  if (input.title.length > 200) fields.title = "Title must be 200 characters or fewer";
  if (!DOC_TYPES.includes(input.type)) fields.type = "Choose a document type";
  if (Object.keys(fields).length) fail(fields);
  await validate(input.file, "document");
  const rec: DocRec = {
    id: crypto.randomUUID(), clinic_id: me.clinic_id, patient_id: patientId, type: input.type, title: input.title.trim(),
    original_filename: input.file.name, filename: input.file.name, mime_type: input.file.type || "application/octet-stream",
    size_bytes: input.file.size, uploaded_by: ref(me.id), created_at: new Date().toISOString(), blob: input.file,
  };
  docsOf(me.clinic_id).push(rec);
  recordAudit(me.clinic_id, me.id, "document.upload", "document", rec.id);
  return outDoc(rec);
}

export async function mockDocumentFile(id: string): Promise<{ blob: Blob; filename: string }> {
  await delay(200);
  const me = current();
  const d = docsOf(me.clinic_id).find((x) => x.id === id);
  if (!d) throw new ApiError(404, "NOT_FOUND", "Document not found"); // another clinic's file is a 404
  return { blob: d.blob, filename: d.filename };
}

export async function mockDeleteDocument(id: string): Promise<void> {
  await delay();
  const me = current();
  requireAdmin(me);
  const list = docsOf(me.clinic_id);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) throw new ApiError(404, "NOT_FOUND", "Document not found");
  list.splice(idx, 1);
  recordAudit(me.clinic_id, me.id, "document.delete", "document", id);
}

// ---------- images ----------

export async function mockListImages(patientId: string, f: ImageFilters = {}): Promise<Paginated<PatientImage>> {
  await delay();
  const me = current();
  checkPatient(me.clinic_id, patientId);
  const items = imgsOf(me.clinic_id)
    .filter(
      (i) =>
        i.patient_id === patientId &&
        (!f.image_type || i.image_type === f.image_type) &&
        (!f.tooth_number || i.tooth_numbers.includes(f.tooth_number))
    )
    .sort((a, b) => (b.taken_at ?? b.created_at).localeCompare(a.taken_at ?? a.created_at))
    .map(outImg);
  return page(items, f.page, f.limit ?? 24);
}

function checkTeeth(teeth: number[]) {
  const bad = teeth.find((t) => !isValidTooth(t) || t > 48);
  if (bad !== undefined) fail({ tooth_numbers: `${bad} is not a valid tooth number` });
}

export async function mockUploadImage(patientId: string, input: UploadImageInput): Promise<PatientImage> {
  await delay(600);
  const me = current();
  requireImageWrite(me);
  checkPatient(me.clinic_id, patientId);
  if (!IMG_TYPES.includes(input.image_type)) fail({ image_type: "Choose an image type" });
  checkTeeth(input.tooth_numbers);
  await validate(input.file, "image");
  const rec: ImgRec = {
    id: crypto.randomUUID(), clinic_id: me.clinic_id, patient_id: patientId, tooth_case_id: input.tooth_case_id ?? null,
    image_type: input.image_type, tooth_numbers: [...new Set(input.tooth_numbers)].sort((a, b) => a - b),
    taken_at: input.taken_at || null, notes: input.notes?.trim() || null, mime_type: input.file.type || "image/jpeg",
    size_bytes: input.file.size, uploaded_by: ref(me.id), created_at: new Date().toISOString(), blob: input.file,
  };
  imgsOf(me.clinic_id).push(rec);
  recordAudit(me.clinic_id, me.id, "image.upload", "image", rec.id);
  return outImg(rec);
}

export async function mockImageFile(id: string): Promise<Blob> {
  await delay(120);
  const me = current();
  const i = imgsOf(me.clinic_id).find((x) => x.id === id);
  if (!i) throw new ApiError(404, "NOT_FOUND", "Image not found");
  return i.blob;
}

export async function mockUpdateImage(id: string, patch: UpdateImageInput): Promise<PatientImage> {
  await delay();
  const me = current();
  requireImageWrite(me);
  const i = imgsOf(me.clinic_id).find((x) => x.id === id);
  if (!i) throw new ApiError(404, "NOT_FOUND", "Image not found");
  if (patch.image_type) i.image_type = patch.image_type;
  if (patch.tooth_numbers) {
    checkTeeth(patch.tooth_numbers);
    i.tooth_numbers = [...new Set(patch.tooth_numbers)].sort((a, b) => a - b);
  }
  if (patch.tooth_case_id !== undefined) i.tooth_case_id = patch.tooth_case_id;
  if (patch.taken_at !== undefined) i.taken_at = patch.taken_at || null;
  if (patch.notes !== undefined) i.notes = patch.notes?.trim() || null;
  recordAudit(me.clinic_id, me.id, "image.update", "image", id, { fields: Object.keys(patch) });
  return outImg(i);
}

export async function mockDeleteImage(id: string): Promise<void> {
  await delay();
  const me = current();
  requireAdmin(me);
  const list = imgsOf(me.clinic_id);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) throw new ApiError(404, "NOT_FOUND", "Image not found");
  list.splice(idx, 1);
  recordAudit(me.clinic_id, me.id, "image.delete", "image", id);
}
