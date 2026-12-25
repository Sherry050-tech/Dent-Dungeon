// features/billing/api.ts
import { api } from "@/lib/api";
import * as mocks from "@/lib/mocks-billing";
import { listTreatments } from "@/features/treatments/api";
import type {
  CreateInvoiceInput,
  Invoice,
  InvoiceFilters,
  InvoiceListItem,
  Paginated,
  PatientTreatment,
  RecordPaymentInput,
  UpdateInvoiceInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function listInvoices(f: InvoiceFilters = {}): Promise<Paginated<InvoiceListItem>> {
  if (USE_MOCKS) return mocks.mockListInvoices(f);
  const qs = new URLSearchParams();
  if (f.status) qs.set("status", f.status);
  if (f.patient_id) qs.set("patient_id", f.patient_id);
  qs.set("page", String(f.page ?? 1));
  qs.set("limit", String(f.limit ?? 20));
  return api<Paginated<InvoiceListItem>>(`/invoices?${qs.toString()}`);
}

export function getInvoice(id: string): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockGetInvoice(id);
  return api<Invoice>(`/invoices/${id}`);
}

export function createInvoice(input: CreateInvoiceInput): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockCreateInvoice(input);
  return api<Invoice>("/invoices", { method: "POST", body: JSON.stringify(input) });
}

export function updateInvoice(id: string, patch: UpdateInvoiceInput): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockUpdateInvoice(id, patch);
  return api<Invoice>(`/invoices/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
}

export function issueInvoice(id: string): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockIssueInvoice(id);
  return api<Invoice>(`/invoices/${id}/issue`, { method: "POST" });
}

export function recordPayment(id: string, input: RecordPaymentInput): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockRecordPayment(id, input);
  return api<Invoice>(`/invoices/${id}/payments`, { method: "POST", body: JSON.stringify(input) });
}

export function voidInvoice(id: string, reason: string): Promise<Invoice> {
  if (USE_MOCKS) return mocks.mockVoidInvoice(id, reason);
  return api<Invoice>(`/invoices/${id}/void`, { method: "POST", body: JSON.stringify({ reason }) });
}

// Completed treatments that are not on an invoice yet.
// The backend has no invoice_id on treatments; the link is invoice_items.patient_treatment_id.
// So we collect the treatment ids from this patient's non-void invoices and filter them out.
// The server still refuses a treatment that is already billed.
export async function listUnbilledTreatments(patientId: string): Promise<PatientTreatment[]> {
  if (USE_MOCKS) return mocks.mockUnbilledTreatments(patientId);
  const [all, invoices] = await Promise.all([
    listTreatments(patientId, "completed"),
    listInvoices({ patient_id: patientId, limit: 100 }),
  ]);
  const live = invoices.items.filter((i) => i.status !== "void");
  const details = await Promise.all(live.map((i) => getInvoice(i.id)));
  const billed = new Set<string>();
  for (const inv of details) for (const it of inv.items) if (it.patient_treatment_id) billed.add(it.patient_treatment_id);
  return all.filter((t) => !billed.has(t.id));
}
