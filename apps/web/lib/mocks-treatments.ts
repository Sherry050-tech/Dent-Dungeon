// lib/mocks-treatments.ts
// Fake patient treatments (Part 5.5): FDI and surface validation, status flow, locking.
import { ApiError } from "./api";
import { current, delay, fail, users } from "./mocks";
import { recordAudit } from "./mocks-audit";
import { catalogId, catalogOf } from "./mocks-catalog";
import { patientsOf } from "./mocks-patients";
import { isValidTooth, normalizeSurfaces } from "@/features/treatments/tooth";
import type {
  CreateTreatmentInput,
  PatientTreatment,
  TreatmentStatus,
  UpdateTreatmentInput,
} from "@/types/api";

const store = new Map<string, PatientTreatment[]>();

const cents = (v: string | undefined | null) => Math.round(Number(v ?? 0) * 100);
const money = (c: number) => (c / 100).toFixed(2);

const ALLOWED: Record<TreatmentStatus, TreatmentStatus[]> = {
  planned: ["in_progress", "cancelled"],
  in_progress: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

function doctorRef(id: string) {
  const d = users.find((u) => u.id === id)!;
  return { id: d.id, first_name: d.first_name, last_name: d.last_name };
}

function build(
  clinicId: string,
  patientId: string,
  code: string,
  doctorId: string,
  tooth: number | null,
  surfaces: string | null,
  status: TreatmentStatus,
  daysAgo: number
): PatientTreatment {
  const item = catalogOf(clinicId).find((c) => c.code === code)!;
  const created = new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  return {
    id: crypto.randomUUID(),
    patient_id: patientId,
    catalog: { id: item.id, code: item.code, name: item.name },
    doctor: doctorRef(doctorId),
    appointment_id: null,
    tooth_number: tooth,
    surfaces,
    status,
    price: item.default_price,
    discount: "0.00",
    net_price: item.default_price,
    notes: null,
    performed_at: status === "completed" ? created : null,
    created_at: created,
  };
}

function listFor(clinicId: string): PatientTreatment[] {
  if (!store.has(clinicId)) {
    store.set(
      clinicId,
      clinicId === "clinic-1"
        ? [
            build(clinicId, "clinic-1-p-1", "RCT-M", "u-2", 36, "MOD", "in_progress", 3),
            build(clinicId, "clinic-1-p-1", "SCL", "u-2", null, null, "completed", 10),
            build(clinicId, "clinic-1-p-3", "FIL", "u-2", 14, "MO", "planned", 1),
          ]
        : []
    );
  }
  return store.get(clinicId)!;
}

function requireWrite(me: { role: string; is_practitioner: boolean }) {
  if (!(me.role === "admin" || me.role === "doctor" || me.is_practitioner)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  }
}

function checkPatient(clinicId: string, patientId: string) {
  if (!patientsOf(clinicId).some((p) => p.id === patientId && !p.deleted_at)) {
    throw new ApiError(404, "NOT_FOUND", "Patient not found");
  }
}

function checkDoctor(clinicId: string, doctorId: string) {
  const d = users.find(
    (u) =>
      u.id === doctorId &&
      u.clinic_id === clinicId &&
      u.is_active &&
      (u.role === "doctor" || u.is_practitioner)
  );
  if (!d) {
    throw new ApiError(422, "INVALID_PRACTITIONER", "Choose an active dentist", {
      doctor_id: "Choose an active dentist",
    });
  }
}

function checkToothAndSurfaces(tooth: number | null, surfaces: string | null | undefined) {
  if (tooth !== null && !isValidTooth(tooth)) fail({ tooth_number: "Enter a valid FDI tooth number" });
  const s = normalizeSurfaces(tooth, surfaces ?? "");
  if (!s.ok) fail({ surfaces: s.error });
  return s.value;
}

function checkMoney(price: string, discount: string) {
  const f: Record<string, string> = {};
  if (cents(price) < 0) f.price = "Price cannot be negative";
  if (cents(discount) < 0 || cents(discount) > cents(price)) f.discount = "Discount must be between 0 and the price";
  if (Object.keys(f).length) fail(f);
}

function findOwn(id: string): PatientTreatment {
  const me = current();
  const t = listFor(me.clinic_id).find((x) => x.id === id);
  if (!t) throw new ApiError(404, "NOT_FOUND", "Treatment not found");
  return t;
}

export async function mockListTreatments(patientId: string, status?: TreatmentStatus): Promise<PatientTreatment[]> {
  await delay();
  const me = current();
  checkPatient(me.clinic_id, patientId);
  return listFor(me.clinic_id)
    .filter((t) => t.patient_id === patientId && (!status || t.status === status))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function mockCreateTreatment(patientId: string, input: CreateTreatmentInput): Promise<PatientTreatment> {
  await delay();
  const me = current();
  requireWrite(me);
  checkPatient(me.clinic_id, patientId);
  const item = catalogOf(me.clinic_id).find((c) => c.id === input.catalog_id);
  if (!item) fail({ catalog_id: "Choose a treatment from the price list" });
  if (!item.is_active) {
    throw new ApiError(422, "CATALOG_ITEM_INACTIVE", "That treatment is deactivated", {
      catalog_id: "This treatment is deactivated. Choose another one.",
    });
  }
  checkDoctor(me.clinic_id, input.doctor_id);
  const tooth = input.tooth_number ?? null;
  const surfaces = checkToothAndSurfaces(tooth, input.surfaces);
  const price = input.price ?? item.default_price;
  const discount = input.discount ?? "0.00";
  checkMoney(price, discount);

  const t: PatientTreatment = {
    id: crypto.randomUUID(),
    patient_id: patientId,
    catalog: { id: item.id, code: item.code, name: item.name },
    doctor: doctorRef(input.doctor_id),
    appointment_id: input.appointment_id ?? null,
    tooth_number: tooth,
    surfaces,
    status: "planned",
    price: money(cents(price)),
    discount: money(cents(discount)),
    net_price: money(cents(price) - cents(discount)),
    notes: input.notes?.trim() || null,
    performed_at: null,
    created_at: new Date().toISOString(),
  };
  listFor(me.clinic_id).push(t);
  recordAudit(me.clinic_id, me.id, "treatment.create", "treatment", t.id);
  return t;
}

export async function mockUpdateTreatment(id: string, patch: UpdateTreatmentInput): Promise<PatientTreatment> {
  await delay();
  const me = current();
  requireWrite(me);
  const t = findOwn(id);
  if (t.status === "completed" || t.status === "cancelled") {
    throw new ApiError(400, "TREATMENT_LOCKED", "Completed treatments cannot be edited.");
  }
  if (patch.status && patch.status !== t.status && !ALLOWED[t.status].includes(patch.status)) {
    throw new ApiError(400, "INVALID_STATUS_CHANGE", "That status change is not allowed");
  }
  if (patch.doctor_id) {
    checkDoctor(me.clinic_id, patch.doctor_id);
    t.doctor = doctorRef(patch.doctor_id);
  }
  const tooth = patch.tooth_number !== undefined ? patch.tooth_number : t.tooth_number;
  if (patch.tooth_number !== undefined || patch.surfaces !== undefined) {
    const surfaces = patch.surfaces !== undefined ? patch.surfaces : t.surfaces;
    t.surfaces = checkToothAndSurfaces(tooth, surfaces);
    t.tooth_number = tooth;
  }
  const price = patch.price ?? t.price;
  const discount = patch.discount ?? t.discount;
  if (patch.price !== undefined || patch.discount !== undefined) {
    checkMoney(price, discount);
    t.price = money(cents(price));
    t.discount = money(cents(discount));
    t.net_price = money(cents(price) - cents(discount));
  }
  if (patch.notes !== undefined) t.notes = patch.notes?.trim() || null;
  if (patch.appointment_id !== undefined) t.appointment_id = patch.appointment_id;

  if (patch.status && patch.status !== t.status) {
    const from = t.status;
    t.status = patch.status;
    if (patch.status === "completed") t.performed_at = new Date().toISOString();
    recordAudit(me.clinic_id, me.id, "treatment.status", "treatment", t.id, { from, to: patch.status });
  } else {
    recordAudit(me.clinic_id, me.id, "treatment.update", "treatment", t.id, { fields: Object.keys(patch) });
  }
  return t;
}

export async function mockDeleteTreatment(id: string): Promise<void> {
  await delay();
  const me = current();
  requireWrite(me);
  const t = findOwn(id);
  if (t.status !== "planned") {
    throw new ApiError(400, "TREATMENT_LOCKED", "Only planned treatments can be deleted.");
  }
  const list = listFor(me.clinic_id);
  list.splice(list.indexOf(t), 1);
  recordAudit(me.clinic_id, me.id, "treatment.delete", "treatment", id);
}

export { catalogId };