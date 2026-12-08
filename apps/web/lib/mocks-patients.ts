// lib/mocks-patients.ts
// In-memory fake patients, matching Part 5.2 of the Phase 2 plan.
// Needs three exports added to lib/mocks.ts: delay, fail, current (see instructions).
import { allAppointments } from "./mocks-appointments";
import { mockListTreatments } from "./mocks-treatments";
import { ApiError } from "./api";
import { current, delay, fail } from "./mocks";
import type {
  CreatePatientInput,
  DuplicateMatch,
  Paginated,
  Patient,
  PatientFilters,
  PatientListItem,
  PatientSummary,
  UpdatePatientInput,
} from "@/types/api";

type MockPatient = Patient & { deleted_at: string | null };

const store = new Map<string, MockPatient[]>();
const counters = new Map<string, number>();

const PHONE_RE = /^[0-9 +\-()]{7,20}$/;

function seedFor(clinicId: string): MockPatient[] {
  if (clinicId !== "clinic-1" && clinicId !== "clinic-2") return [];
  const base = [
    ["Ali", "Khan", "male", "1995-04-12", "0300 1234567", "Penicillin"],
    ["Sana", "Iqbal", "female", "1990-08-03", "0321 5550101", null],
    ["Usman", "Raza", "male", "1988-01-21", "0333 4440202", null],
    ["Hira", "Malik", "female", "2001-11-30", "0345 6660303", "Latex"],
    ["Ahmed", "Khan", "male", "1979-06-15", "0300 7770404", null],
    ["Fatima", "Noor", "female", "2015-02-09", "0312 8880505", null],
    ["Bilal", "Hussain", "male", "1993-09-27", "0322 9990606", null],
    ["Ayesha", "Siddiqui", "female", "1985-12-05", "0334 1110707", "Aspirin"],
    ["Hamza", "Sheikh", "male", "1998-03-18", "0346 2220808", null],
    ["Zainab", "Farooq", "female", "1972-07-22", "0301 3330909", null],
    ["Imran", "Butt", "male", "1967-10-10", "0313 4441010", null],
    ["Maryam", "Aslam", "female", "2008-05-14", "0323 5551111", null],
  ] as const;
  counters.set(clinicId, base.length);
  return base.map((b, i) => ({
    id: `${clinicId}-p-${i + 1}`,
    clinic_id: clinicId,
    patient_number: `P-${String(i + 1).padStart(6, "0")}`,
    first_name: b[0],
    last_name: b[1],
    gender: b[2],
    date_of_birth: b[3],
    phone: b[4],
    emergency_contact_name: null,
    emergency_contact_phone: null,
    allergies: b[5],
    medical_history: null,
    medications: null,
    notes: null,
    created_at: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
  }));
}

export function patientsOf(clinicId: string): MockPatient[] {
  if (!store.has(clinicId)) store.set(clinicId, seedFor(clinicId));
  return store.get(clinicId)!;
}

function nextNumber(clinicId: string): string {
  patientsOf(clinicId); // make sure the clinic is seeded first
  const n = (counters.get(clinicId) ?? 0) + 1;
  counters.set(clinicId, n);
  return `P-${String(n).padStart(6, "0")}`;
}

const clean = (v: string | null | undefined): string | null => {
  const t = (v ?? "").trim();
  return t === "" ? null : t;
};

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function validate(input: UpdatePatientInput, creating: boolean) {
  const f: Record<string, string> = {};
  if (creating || input.first_name !== undefined) {
    if (!input.first_name || !input.first_name.trim()) f.first_name = "First name is required";
    else if (input.first_name.trim().length > 80) f.first_name = "Use up to 80 characters";
  }
  if (creating || input.last_name !== undefined) {
    if (!input.last_name || !input.last_name.trim()) f.last_name = "Last name is required";
    else if (input.last_name.trim().length > 80) f.last_name = "Use up to 80 characters";
  }
  for (const key of ["phone", "emergency_contact_phone"] as const) {
    const v = clean(input[key]);
    if (v && !PHONE_RE.test(v)) f[key] = "Enter a valid phone number";
  }
  const dob = clean(input.date_of_birth);
  if (dob && (dob < "1900-01-01" || dob > todayISO())) {
    f.date_of_birth = "Enter a valid date of birth";
  }
  for (const key of ["allergies", "medical_history", "medications", "notes"] as const) {
    if ((input[key] ?? "").length > 5000) f[key] = "Use up to 5000 characters";
  }
  if (Object.keys(f).length) fail(f);
}

function matchesSearch(p: MockPatient, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const digits = (p.phone ?? "").replace(/\D/g, "");
  return words.every(
    (w) =>
      p.first_name.toLowerCase().startsWith(w) ||
      p.last_name.toLowerCase().startsWith(w) ||
      p.patient_number.toLowerCase().startsWith(w) ||
      (/\d/.test(w) && digits.includes(w.replace(/\D/g, "")))
  );
}

function strip(p: MockPatient): Patient {
  const { deleted_at, ...rest } = p;
  void deleted_at;
  return rest;
}

function findOwn(id: string): MockPatient {
  const me = current();
  const p = patientsOf(me.clinic_id).find((x) => x.id === id && !x.deleted_at);
  if (!p) throw new ApiError(404, "NOT_FOUND", "Patient not found");
  return p;
}

export async function mockListPatients(
  f: PatientFilters = {}
): Promise<Paginated<PatientListItem>> {
  await delay();
  const me = current();
  let items = patientsOf(me.clinic_id).filter((p) => !p.deleted_at);
  if (f.search?.trim()) items = items.filter((p) => matchesSearch(p, f.search!));
  items.sort(
    (a, b) =>
      a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name)
  );
  const page = f.page ?? 1;
  const limit = f.limit ?? 20;
  return {
    items: items.slice((page - 1) * limit, page * limit).map((p) => ({
      id: p.id,
      patient_number: p.patient_number,
      first_name: p.first_name,
      last_name: p.last_name,
      phone: p.phone,
      date_of_birth: p.date_of_birth,
      gender: p.gender,
      last_visit: null, // filled in by the appointment mocks in F11
      next_appointment: null,
    })),
    total: items.length,
    page,
    limit,
  };
}

export async function mockCreatePatient(input: CreatePatientInput): Promise<Patient> {
  await delay();
  const me = current();
  validate(input, true);
  const list = patientsOf(me.clinic_id);

  const first = input.first_name.trim().toLowerCase();
  const last = input.last_name.trim().toLowerCase();
  const dob = clean(input.date_of_birth);
  const phone = clean(input.phone);
  const duplicates: DuplicateMatch[] = list
    .filter(
      (p) =>
        !p.deleted_at &&
        p.first_name.toLowerCase() === first &&
        p.last_name.toLowerCase() === last &&
        ((dob && p.date_of_birth === dob) || (phone && p.phone === phone))
    )
    .map((p) => ({
      id: p.id,
      patient_number: p.patient_number,
      first_name: p.first_name,
      last_name: p.last_name,
      phone: p.phone,
      date_of_birth: p.date_of_birth,
    }));
  if (duplicates.length && !input.confirm_duplicate) {
    throw new ApiError(
      409,
      "DUPLICATE_PATIENT",
      "This patient may already exist",
      {},
      { matches: duplicates }
    );
  }

  const now = new Date().toISOString();
  const p: MockPatient = {
    id: crypto.randomUUID(),
    clinic_id: me.clinic_id,
    patient_number: nextNumber(me.clinic_id),
    first_name: input.first_name.trim(),
    last_name: input.last_name.trim(),
    gender: input.gender ?? null,
    date_of_birth: dob,
    phone,
    emergency_contact_name: clean(input.emergency_contact_name),
    emergency_contact_phone: clean(input.emergency_contact_phone),
    allergies: clean(input.allergies),
    medical_history: clean(input.medical_history),
    medications: clean(input.medications),
    notes: clean(input.notes),
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  list.push(p);
  return strip(p);
}

export async function mockGetPatient(id: string): Promise<Patient> {
  await delay(200);
  return strip(findOwn(id));
}

export async function mockUpdatePatient(
  id: string,
  patch: UpdatePatientInput
): Promise<Patient> {
  await delay();
  const p = findOwn(id);
  if (patch.first_name === null || patch.last_name === null) {
    fail({ [patch.first_name === null ? "first_name" : "last_name"]: "This field cannot be empty" });
  }
  validate(patch, false);

  if (patch.first_name !== undefined) p.first_name = patch.first_name!.trim();
  if (patch.last_name !== undefined) p.last_name = patch.last_name!.trim();
  if (patch.gender !== undefined) p.gender = patch.gender;
  if (patch.date_of_birth !== undefined) p.date_of_birth = clean(patch.date_of_birth);
  if (patch.phone !== undefined) p.phone = clean(patch.phone);
  if (patch.emergency_contact_name !== undefined) p.emergency_contact_name = clean(patch.emergency_contact_name);
  if (patch.emergency_contact_phone !== undefined) p.emergency_contact_phone = clean(patch.emergency_contact_phone);
  if (patch.allergies !== undefined) p.allergies = clean(patch.allergies);
  if (patch.medical_history !== undefined) p.medical_history = clean(patch.medical_history);
  if (patch.medications !== undefined) p.medications = clean(patch.medications);
  if (patch.notes !== undefined) p.notes = clean(patch.notes);
  p.updated_at = new Date().toISOString();
  return strip(p);
}

export async function mockDeletePatient(id: string): Promise<void> {
  await delay();
  const me = current();
  if (me.role !== "admin") {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  }
  findOwn(id).deleted_at = new Date().toISOString(); // soft delete; the number is never reused
}

export async function mockGetPatientSummary(id: string): Promise<PatientSummary> {
  await delay();
  const me = current();
  const patient = strip(findOwn(id));
  const now = Date.now();
  const upcoming = allAppointments(me.clinic_id)
    .filter(
      (a) =>
        a.patient.id === id &&
        new Date(a.end_time).getTime() >= now &&
        (a.status === "scheduled" || a.status === "confirmed")
    )
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .slice(0, 5);
  const active = (await mockListTreatments(id)).filter(
    (t) => t.status === "planned" || t.status === "in_progress"
  );
  return { patient, upcoming_appointments: upcoming, active_treatments: active };
}

