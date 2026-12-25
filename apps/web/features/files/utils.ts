// features/files/utils.ts
// Client-side checks give fast feedback. The server checks again and is the real gatekeeper.
import type { DocumentType, ImageType } from "@/types/api";

export const MB = 1024 * 1024;
export const DOC_MAX = 10 * MB;
export const IMAGE_MAX = 25 * MB;
export const DOC_EXTENSIONS = ["pdf", "jpg", "jpeg", "png", "docx"];
export const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "dcm", "dicom"];

export const DOC_TYPES: { value: DocumentType; label: string }[] = [
  { value: "consent_form", label: "Consent form" },
  { value: "prescription", label: "Prescription" },
  { value: "lab_report", label: "Lab report" },
  { value: "referral", label: "Referral" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
];

export const IMAGE_TYPES: { value: ImageType; label: string }[] = [
  { value: "xray_periapical", label: "X-ray, periapical" },
  { value: "xray_bitewing", label: "X-ray, bitewing" },
  { value: "xray_panoramic", label: "X-ray, panoramic" },
  { value: "cbct", label: "CBCT scan" },
  { value: "intraoral_photo", label: "Intraoral photo" },
  { value: "extraoral_photo", label: "Extraoral photo" },
  { value: "other", label: "Other" },
];

export const docTypeLabel = (t: DocumentType) => DOC_TYPES.find((x) => x.value === t)?.label ?? t;
export const imageTypeLabel = (t: ImageType) => IMAGE_TYPES.find((x) => x.value === t)?.label ?? t;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < MB) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / MB).toFixed(1)} MB`;
}

const ext = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** Returns an error message, or null when the file looks acceptable. */
export function checkFile(file: File, kind: "document" | "image"): string | null {
  const allowed = kind === "document" ? DOC_EXTENSIONS : IMAGE_EXTENSIONS;
  const max = kind === "document" ? DOC_MAX : IMAGE_MAX;
  if (!allowed.includes(ext(file.name))) {
    return `This file type is not allowed. Use ${allowed.map((e) => e.toUpperCase()).join(", ")}.`;
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > max) return `This file is too large. The limit is ${max / MB} MB (this one is ${formatBytes(file.size)}).`;
  return null;
}

// Plain-language text for the server's file errors.
export function fileErrorMessage(code: string, fallback: string, kind: "document" | "image"): string {
  if (code === "FILE_TOO_LARGE") return `The server rejected the file: it is larger than ${kind === "document" ? 10 : 25} MB.`;
  if (code === "UNSUPPORTED_FILE_TYPE") return "The server rejected the file: its content is not an allowed type, even if the name looks right.";
  return fallback;
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
