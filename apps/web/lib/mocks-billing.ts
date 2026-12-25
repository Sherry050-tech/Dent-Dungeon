// lib/mocks-billing.ts
// Fake invoices and payments (Part 4.4). Enforces the same rules the real server must:
// total = subtotal - discount, paid_amount never exceeds total, payments only on issued invoices,
// a treatment can be billed once, void is admin-only and drops out of the outstanding balance.
import { ApiError } from "./api";
import { current, delay, fail, prefs, users } from "./mocks";
import { recordAudit } from "./mocks-audit";
import { patientsOf } from "./mocks-patients";
import { mockListTreatments } from "./mocks-treatments";
import { dateKeyInTz, startOfDayUtc, addDaysKey } from "./tz";
import type {
  CreateInvoiceInput,
  Invoice,
  InvoiceFilters,
  InvoiceItem,
  InvoiceListItem,
  InvoiceStatus,
  Paginated,
  PatientTreatment,
  Payment,
  PaymentMethod,
  RecordPaymentInput,
  UpdateInvoiceInput,
} from "@/types/api";

type Rec = Invoice & { clinic_id: string };
const store = new Map<string, Rec[]>();
const counters = new Map<string, number>();

const cents = (v: string | number | undefined | null) => Math.round(Number(v ?? 0) * 100);
const money = (c: number) => (c / 100).toFixed(2);
const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const METHODS: PaymentMethod[] = ["cash", "card", "bank_transfer", "mobile_wallet", "other"];

function ref(id: string) {
  const u = users.find((x) => x.id === id);
  return u ? { id: u.id, first_name: u.first_name, last_name: u.last_name } : null;
}

function nextNumber(clinicId: string): string {
  const n = (counters.get(clinicId) ?? 0) + 1;
  counters.set(clinicId, n);
  return `INV-${new Date().getFullYear()}-${String(n).padStart(6, "0")}`;
}

function patientRef(clinicId: string, patientId: string) {
  const p = patientsOf(clinicId).find((x) => x.id === patientId && !x.deleted_at);
  if (!p) throw new ApiError(404, "NOT_FOUND", "Patient not found");
  return { id: p.id, first_name: p.first_name, last_name: p.last_name, patient_number: p.patient_number };
}

function line(desc: string, qty: number, price: string, treatmentId: string | null = null): InvoiceItem {
  return {
    id: crypto.randomUUID(), patient_treatment_id: treatmentId, description: desc, quantity: qty,
    unit_price: money(cents(price)), line_total: money(cents(price) * qty),
  };
}

function build(
  clinicId: string, patientId: string, status: InvoiceStatus, items: InvoiceItem[], discount: string,
  payments: Payment[], daysAgo: number
): Rec {
  const subtotal = items.reduce((s, i) => s + cents(i.line_total), 0);
  const total = subtotal - cents(discount);
  const paid = payments.reduce((s, p) => s + cents(p.amount), 0);
  return {
    id: crypto.randomUUID(), clinic_id: clinicId, invoice_number: nextNumber(clinicId),
    patient_id: patientId, patient: patientRef(clinicId, patientId), status,
    subtotal: money(subtotal), discount: money(cents(discount)), total: money(total), paid_amount: money(paid),
    issued_at: status === "draft" ? null : ago(daysAgo), due_date: null, notes: null, void_reason: null,
    items, payments, created_at: ago(daysAgo),
  };
}

function invoicesOf(clinicId: string): Rec[] {
  if (!store.has(clinicId)) {
    const list: Rec[] = [];
    store.set(clinicId, list);
    if (clinicId === "clinic-1") {
      const pay = (amount: string, method: PaymentMethod, days: number): Payment => ({
        id: crypto.randomUUID(), amount, method, reference: null, paid_at: ago(days), received_by: ref("u-3"),
      });
      list.push(
        build(clinicId, "clinic-1-p-1", "partially_paid", [line("Consultation", 1, "2000")], "0", [pay("500", "cash", 2)], 6),
        build(clinicId, "clinic-1-p-3", "draft", [line("Teeth whitening", 1, "12000")], "1000", [], 1),
        build(clinicId, "clinic-1-p-2", "paid", [line("Scaling", 1, "3500")], "0", [pay("3500", "card", 0)], 0)
      );
    }
  }
  return store.get(clinicId)!;
}

function requireBilling(me: { role: string }) {
  if (!(me.role === "admin" || me.role === "receptionist")) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  }
}

function find(id: string): Rec {
  const me = current();
  const inv = invoicesOf(me.clinic_id).find((x) => x.id === id);
  if (!inv) throw new ApiError(404, "NOT_FOUND", "Invoice not found");
  return inv;
}

const view = (r: Rec): Invoice => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { clinic_id, ...rest } = r;
  return structuredClone(rest);
};
const listItem = (r: Rec): InvoiceListItem => ({
  id: r.id, invoice_number: r.invoice_number, patient: r.patient, status: r.status, total: r.total,
  paid_amount: r.paid_amount, issued_at: r.issued_at, due_date: r.due_date, created_at: r.created_at,
});

function billedTreatmentIds(clinicId: string): Set<string> {
  const ids = new Set<string>();
  for (const inv of invoicesOf(clinicId)) {
    if (inv.status === "void") continue; // a voided invoice frees its treatments
    for (const it of inv.items) if (it.patient_treatment_id) ids.add(it.patient_treatment_id);
  }
  return ids;
}

function recompute(inv: Rec, discount: string) {
  const subtotal = inv.items.reduce((s, i) => s + cents(i.line_total), 0);
  if (cents(discount) < 0 || cents(discount) > subtotal) fail({ discount: "Discount must be between 0 and the subtotal" });
  inv.subtotal = money(subtotal);
  inv.discount = money(cents(discount));
  inv.total = money(subtotal - cents(discount));
}

export async function mockUnbilledTreatments(patientId: string): Promise<PatientTreatment[]> {
  const me = current();
  requireBilling(me);
  const billed = billedTreatmentIds(me.clinic_id);
  return (await mockListTreatments(patientId, "completed")).filter((t) => !billed.has(t.id));
}

export async function mockListInvoices(f: InvoiceFilters = {}): Promise<Paginated<InvoiceListItem>> {
  await delay();
  const me = current();
  requireBilling(me);
  const items = invoicesOf(me.clinic_id)
    .filter((i) => (!f.status || i.status === f.status) && (!f.patient_id || i.patient.id === f.patient_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(listItem);
  const page = f.page ?? 1;
  const limit = f.limit ?? 20;
  return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit };
}

export async function mockGetInvoice(id: string): Promise<Invoice> {
  await delay();
  requireBilling(current());
  return view(find(id));
}

export async function mockCreateInvoice(input: CreateInvoiceInput): Promise<Invoice> {
  await delay(400);
  const me = current();
  requireBilling(me);
  const patient = patientRef(me.clinic_id, input.patient_id);

  const items: InvoiceItem[] = [];
  if (input.treatment_ids?.length) {
    const all = await mockListTreatments(input.patient_id);
    const billed = billedTreatmentIds(me.clinic_id);
    for (const tid of input.treatment_ids) {
      const t = all.find((x) => x.id === tid);
      if (!t) fail({ treatment_ids: "A selected treatment was not found for this patient" });
      if (t.status !== "completed") fail({ treatment_ids: `${t.catalog.name} is not completed yet` });
      if (billed.has(t.id)) fail({ treatment_ids: `${t.catalog.name} is already on an invoice` });
      items.push(line(t.catalog.name + (t.tooth_number ? ` (tooth ${t.tooth_number})` : ""), 1, t.net_price, t.id));
    }
  }
  for (const c of input.custom_items ?? []) {
    if (!c.description.trim()) fail({ custom_items: "Every custom line needs a description" });
    if (!Number.isInteger(c.quantity) || c.quantity < 1) fail({ custom_items: "Quantity must be a whole number, 1 or more" });
    if (cents(c.unit_price) < 0) fail({ custom_items: "Price cannot be negative" });
    items.push(line(c.description.trim(), c.quantity, c.unit_price));
  }
  if (items.length === 0) fail({ items: "Add at least one treatment or custom line" });

  const inv: Rec = {
    id: crypto.randomUUID(), clinic_id: me.clinic_id, invoice_number: nextNumber(me.clinic_id), patient_id: patient.id,
    patient, status: "draft", subtotal: "0.00", discount: "0.00", total: "0.00", paid_amount: "0.00", issued_at: null,
    due_date: input.due_date || null, notes: input.notes?.trim() || null, void_reason: null, items, payments: [],
    created_at: new Date().toISOString(),
  };
  recompute(inv, input.discount ?? "0");
  invoicesOf(me.clinic_id).push(inv);
  recordAudit(me.clinic_id, me.id, "invoice.create", "invoice", inv.id);
  return view(inv);
}

export async function mockUpdateInvoice(id: string, patch: UpdateInvoiceInput): Promise<Invoice> {
  await delay();
  const me = current();
  requireBilling(me);
  const inv = find(id);
  if (inv.status !== "draft") throw new ApiError(400, "INVOICE_LOCKED", "Only a draft invoice can be edited.");
  if (patch.discount !== undefined) recompute(inv, patch.discount);
  if (patch.due_date !== undefined) inv.due_date = patch.due_date || null;
  if (patch.notes !== undefined) inv.notes = patch.notes?.trim() || null;
  recordAudit(me.clinic_id, me.id, "invoice.update", "invoice", id, { fields: Object.keys(patch) });
  return view(inv);
}

export async function mockIssueInvoice(id: string): Promise<Invoice> {
  await delay();
  const me = current();
  requireBilling(me);
  const inv = find(id);
  if (inv.status !== "draft") throw new ApiError(400, "INVOICE_LOCKED", "This invoice has already been issued.");
  inv.status = cents(inv.total) === 0 ? "paid" : "issued";
  inv.issued_at = new Date().toISOString();
  recordAudit(me.clinic_id, me.id, "invoice.issue", "invoice", id);
  return view(inv);
}

export async function mockRecordPayment(id: string, input: RecordPaymentInput): Promise<Invoice> {
  await delay(400);
  const me = current();
  requireBilling(me);
  const inv = find(id);
  if (inv.status !== "issued" && inv.status !== "partially_paid") {
    throw new ApiError(400, "INVOICE_NOT_PAYABLE", inv.status === "draft" ? "Issue the invoice before recording a payment." : `A ${inv.status} invoice cannot take payments.`);
  }
  const amount = cents(input.amount);
  const f: Record<string, string> = {};
  if (!(amount > 0)) f.amount = "Amount must be more than zero";
  if (!METHODS.includes(input.method)) f.method = "Choose a payment method";
  if (Object.keys(f).length) fail(f);
  const balance = cents(inv.total) - cents(inv.paid_amount);
  if (amount > balance) {
    throw new ApiError(400, "OVERPAYMENT", `This payment is more than the remaining balance (${money(balance)}).`, { amount: `Cannot be more than ${money(balance)}` });
  }
  inv.payments.push({
    id: crypto.randomUUID(), amount: money(amount), method: input.method, reference: input.reference?.trim() || null,
    paid_at: input.paid_at ?? new Date().toISOString(), received_by: ref(me.id),
  });
  const paid = cents(inv.paid_amount) + amount;
  inv.paid_amount = money(paid);
  inv.status = paid === cents(inv.total) ? "paid" : "partially_paid";
  recordAudit(me.clinic_id, me.id, "invoice.payment", "invoice", id);
  return view(inv);
}

export async function mockVoidInvoice(id: string, reason: string): Promise<Invoice> {
  await delay();
  const me = current();
  if (me.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Only an admin can void an invoice");
  const inv = find(id);
  if (inv.status === "void") throw new ApiError(400, "INVOICE_NOT_PAYABLE", "This invoice is already void.");
  if (!reason.trim()) fail({ reason: "Enter a reason" });
  inv.status = "void";
  inv.void_reason = reason.trim();
  recordAudit(me.clinic_id, me.id, "invoice.void", "invoice", id);
  return view(inv);
}

// Used by the dashboard mock: today's payments and the unpaid balance of live invoices.
export function billingFigures(clinicId: string): { revenue: string; outstanding: string } {
  const tz = prefs.get(clinicId)?.timezone ?? "Asia/Karachi";
  const key = dateKeyInTz(new Date(), tz);
  const start = startOfDayUtc(key, tz).getTime();
  const end = startOfDayUtc(addDaysKey(key, 1), tz).getTime();
  let revenue = 0;
  let outstanding = 0;
  for (const inv of invoicesOf(clinicId)) {
    for (const p of inv.payments) {
      const t = new Date(p.paid_at).getTime();
      if (t >= start && t < end) revenue += cents(p.amount);
    }
    if (inv.status === "issued" || inv.status === "partially_paid") outstanding += cents(inv.total) - cents(inv.paid_amount);
  }
  return { revenue: money(revenue), outstanding: money(outstanding) };
}
