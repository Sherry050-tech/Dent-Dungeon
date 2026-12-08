// lib/mocks-appointments.ts
// Fake appointments matching Part 5.4: time zones, conflicts, status rules, availability.
// Needs these exports added to lib/mocks.ts: delay, fail, current, users, prefs
// and this one added to lib/mocks-patients.ts: patientsOf.
import { ApiError } from "./api";
import { current, delay, fail, prefs, users } from "./mocks";
import { recordAudit } from "./mocks-audit";
import { patientsOf } from "./mocks-patients";
import { addDaysKey, dateKeyInTz, hhmm, timeToMinutes, toIsoUtc, weekdayKeyOf } from "./tz";
import type {
  Appointment,
  AppointmentFilters,
  AppointmentStatus,
  Availability,
  CreateAppointmentInput,
  Paginated,
  UpdateAppointmentInput,
} from "@/types/api";

type MockAppt = {
  id: string;
  clinic_id: string;
  patient_id: string;
  doctor_id: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  cancelled_reason: string | null;
};

const store = new Map<string, MockAppt[]>();
const isActive = (s: AppointmentStatus) => s !== "cancelled" && s !== "no_show";
const tzOf = (clinicId: string) => prefs.get(clinicId)?.timezone ?? "Asia/Karachi";

const ALLOWED: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ["confirmed", "in_progress", "cancelled", "no_show"],
  confirmed: ["in_progress", "cancelled", "no_show"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
  no_show: [],
};

function seed(clinicId: string): MockAppt[] {
  if (clinicId !== "clinic-1") return [];
  const tz = tzOf(clinicId);
  const today = dateKeyInTz(new Date(), tz);
  const rows = [
    { d: -1, t: "10:00", min: 30, p: 1, doc: "u-2", s: "completed", r: "Scaling" },
    { d: -1, t: "12:00", min: 30, p: 10, doc: "u-2", s: "no_show", r: "Checkup" },
    { d: 0, t: "09:00", min: 30, p: 2, doc: "u-2", s: "completed", r: "Filling" },
    { d: 0, t: "09:45", min: 45, p: 3, doc: "u-2", s: "in_progress", r: "Root canal" },
    { d: 0, t: "11:15", min: 30, p: 4, doc: "u-1", s: "scheduled", r: "Checkup" },
    { d: 0, t: "14:00", min: 30, p: 5, doc: "u-2", s: "confirmed", r: "Toothache" },
    { d: 0, t: "16:00", min: 30, p: 9, doc: "u-2", s: "cancelled", r: "Whitening" },
    { d: 1, t: "10:00", min: 30, p: 6, doc: "u-2", s: "scheduled", r: "Checkup" },
    { d: 1, t: "11:00", min: 45, p: 7, doc: "u-1", s: "scheduled", r: "Extraction" },
    { d: 2, t: "15:00", min: 30, p: 8, doc: "u-2", s: "scheduled", r: "Scaling" },
  ] as const;
  return rows.map((r) => {
    const start = toIsoUtc(addDaysKey(today, r.d), r.t, tz);
    return {
      id: crypto.randomUUID(),
      clinic_id: clinicId,
      patient_id: `clinic-1-p-${r.p}`,
      doctor_id: r.doc,
      start_time: start,
      end_time: new Date(new Date(start).getTime() + r.min * 60000).toISOString(),
      status: r.s,
      reason: r.r,
      notes: null,
      cancelled_reason: r.s === "cancelled" ? "Patient asked to cancel" : null,
    };
  });
}

function apptsOf(clinicId: string): MockAppt[] {
  if (!store.has(clinicId)) store.set(clinicId, seed(clinicId));
  return store.get(clinicId)!;
}

function out(a: MockAppt): Appointment {
  const p = patientsOf(a.clinic_id).find((x) => x.id === a.patient_id)!;
  const d = users.find((x) => x.id === a.doctor_id)!;
  return {
    id: a.id,
    patient: {
      id: p.id,
      patient_number: p.patient_number,
      first_name: p.first_name,
      last_name: p.last_name,
      phone: p.phone,
    },
    doctor: { id: d.id, first_name: d.first_name, last_name: d.last_name },
    start_time: a.start_time,
    end_time: a.end_time,
    status: a.status,
    reason: a.reason,
    notes: a.notes,
    cancelled_reason: a.cancelled_reason,
  };
}

export function allAppointments(clinicId: string): Appointment[] {
  return apptsOf(clinicId).map(out);
}

const TZ_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function parseTime(value: string, field: string): Date {
  if (!TZ_RE.test(value)) {
    fail({ [field]: "Include a time zone, for example 2026-11-02T09:00:00+05:00" });
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) fail({ [field]: "Enter a valid date and time" });
  return d;
}

function checkDuration(start: Date, end: Date) {
  if (end <= start) fail({ end_time: "End time must be after the start time" });
  const mins = (end.getTime() - start.getTime()) / 60000;
  if (mins < 5 || mins > 480) fail({ end_time: "Duration must be between 5 minutes and 8 hours" });
}

function checkPractitioner(clinicId: string, doctorId: string) {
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

function checkConflict(clinicId: string, doctorId: string, start: Date, end: Date, ignoreId?: string) {
  const clashes = apptsOf(clinicId).filter(
    (a) =>
      a.doctor_id === doctorId &&
      a.id !== ignoreId &&
      isActive(a.status) &&
      new Date(a.start_time) < end &&
      new Date(a.end_time) > start
  );
  if (clashes.length) {
    throw new ApiError(
      409,
      "APPOINTMENT_CONFLICT",
      "The dentist already has an appointment at that time",
      {},
      {
        conflicts: clashes.map((a) => {
          const p = patientsOf(clinicId).find((x) => x.id === a.patient_id)!;
          return {
            id: a.id,
            start_time: a.start_time,
            end_time: a.end_time,
            patient_name: `${p.first_name} ${p.last_name}`,
          };
        }),
      }
    );
  }
}

function assertCanEdit(me: { role: string; id: string }, doctorId: string) {
  if (me.role === "doctor" && doctorId !== me.id) {
    throw new ApiError(403, "FORBIDDEN", "Doctors can only manage their own appointments");
  }
}

function findOwn(id: string): MockAppt {
  const me = current();
  const a = apptsOf(me.clinic_id).find((x) => x.id === id);
  if (!a) throw new ApiError(404, "NOT_FOUND", "Appointment not found");
  return a;
}

export async function mockListAppointments(f: AppointmentFilters = {}): Promise<Paginated<Appointment>> {
  await delay();
  const me = current();
  let items = apptsOf(me.clinic_id);
  if (f.from && f.to) {
    const from = new Date(f.from);
    const to = new Date(f.to);
    if ((to.getTime() - from.getTime()) / 86_400_000 > 62) {
      fail({ to: "The date range can be at most 62 days" });
    }
    items = items.filter((a) => new Date(a.start_time) < to && new Date(a.end_time) > from);
  } else if (!f.patient_id) {
    fail({ from: "from and to are required" });
  }
  if (f.doctor_id) items = items.filter((a) => a.doctor_id === f.doctor_id);
  if (f.patient_id) items = items.filter((a) => a.patient_id === f.patient_id);
  if (f.status) items = items.filter((a) => a.status === f.status);
  items = [...items].sort((a, b) => a.start_time.localeCompare(b.start_time));
  const page = f.page ?? 1;
  const limit = f.limit ?? 100;
  return {
    items: items.slice((page - 1) * limit, page * limit).map(out),
    total: items.length,
    page,
    limit,
  };
}

export async function mockPatientAppointments(
  patientId: string,
  page = 1,
  limit = 20
): Promise<Paginated<Appointment>> {
  await delay();
  const me = current();
  const items = apptsOf(me.clinic_id)
    .filter((a) => a.patient_id === patientId)
    .sort((a, b) => b.start_time.localeCompare(a.start_time));
  return {
    items: items.slice((page - 1) * limit, page * limit).map(out),
    total: items.length,
    page,
    limit,
  };
}

export async function mockGetAppointment(id: string): Promise<Appointment> {
  await delay(200);
  return out(findOwn(id));
}

export async function mockCreateAppointment(input: CreateAppointmentInput): Promise<Appointment> {
  await delay();
  const me = current();
  assertCanEdit(me, input.doctor_id);
  const start = parseTime(input.start_time, "start_time");
  const end = parseTime(input.end_time, "end_time");
  checkDuration(start, end);
  const patient = patientsOf(me.clinic_id).find((p) => p.id === input.patient_id && !p.deleted_at);
  if (!patient) fail({ patient_id: "Patient not found" });
  checkPractitioner(me.clinic_id, input.doctor_id);
  checkConflict(me.clinic_id, input.doctor_id, start, end);

  const a: MockAppt = {
    id: crypto.randomUUID(),
    clinic_id: me.clinic_id,
    patient_id: input.patient_id,
    doctor_id: input.doctor_id,
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    status: "scheduled",
    reason: input.reason?.trim() || null,
    notes: input.notes?.trim() || null,
    cancelled_reason: null,
  };
  apptsOf(me.clinic_id).push(a);
  recordAudit(me.clinic_id, me.id, "appointment.create", "appointment", a.id);
  return out(a);
}

export async function mockUpdateAppointment(id: string, patch: UpdateAppointmentInput): Promise<Appointment> {
  await delay();
  const me = current();
  const a = findOwn(id);
  assertCanEdit(me, a.doctor_id);

  const detailChange =
    patch.start_time !== undefined ||
    patch.end_time !== undefined ||
    patch.doctor_id !== undefined ||
    patch.reason !== undefined ||
    patch.notes !== undefined;
  if (detailChange && a.status !== "scheduled" && a.status !== "confirmed") {
    throw new ApiError(400, "APPOINTMENT_LOCKED", "Only scheduled or confirmed appointments can be changed");
  }
  if (patch.status && patch.status !== a.status && !ALLOWED[a.status].includes(patch.status)) {
    throw new ApiError(400, "INVALID_STATUS_CHANGE", "That status change is not allowed");
  }
  if (patch.doctor_id && patch.doctor_id !== a.doctor_id) {
    if (me.role === "doctor") {
      throw new ApiError(403, "FORBIDDEN", "Doctors cannot move an appointment to another doctor");
    }
    checkPractitioner(me.clinic_id, patch.doctor_id);
  }

  const start = patch.start_time ? parseTime(patch.start_time, "start_time") : new Date(a.start_time);
  const end = patch.end_time ? parseTime(patch.end_time, "end_time") : new Date(a.end_time);
  const doctorId = patch.doctor_id ?? a.doctor_id;
  const timingChanged =
    start.toISOString() !== a.start_time ||
    end.toISOString() !== a.end_time ||
    doctorId !== a.doctor_id;
  if (timingChanged) {
    checkDuration(start, end);
    checkConflict(me.clinic_id, doctorId, start, end, a.id);
  }

  const fromStatus = a.status;
  const fields: string[] = [];
  if (timingChanged) {
    a.start_time = start.toISOString();
    a.end_time = end.toISOString();
    a.doctor_id = doctorId;
    fields.push("start_time", "end_time");
  }
  if (patch.reason !== undefined) { a.reason = patch.reason?.trim() || null; fields.push("reason"); }
  if (patch.notes !== undefined) { a.notes = patch.notes?.trim() || null; fields.push("notes"); }
  if (patch.status) a.status = patch.status;

  if (patch.status && patch.status !== fromStatus) {
    recordAudit(me.clinic_id, me.id, "appointment.status", "appointment", a.id, { from: fromStatus, to: a.status });
  }
  if (fields.length) {
    recordAudit(me.clinic_id, me.id, "appointment.update", "appointment", a.id, { fields });
  }
  return out(a);
}

export async function mockCancelAppointment(id: string, reason?: string): Promise<Appointment> {
  await delay();
  const me = current();
  const a = findOwn(id);
  assertCanEdit(me, a.doctor_id);
  if (a.status !== "scheduled" && a.status !== "confirmed") {
    throw new ApiError(400, "INVALID_STATUS_CHANGE", "Only scheduled or confirmed appointments can be cancelled");
  }
  a.status = "cancelled";
  a.cancelled_reason = reason?.trim() || null;
  recordAudit(me.clinic_id, me.id, "appointment.cancel", "appointment", a.id);
  return out(a);
}

export async function mockAvailability(doctorId: string, date: string, durationMin = 30): Promise<Availability> {
  await delay(200);
  const me = current();
  const tz = tzOf(me.clinic_id);
  const p = prefs.get(me.clinic_id)!;
  const hours = p.working_hours[weekdayKeyOf(date)];
  if (!hours) return { date, timezone: tz, closed: true, slots: [] };
  checkPractitioner(me.clinic_id, doctorId);

  const open = timeToMinutes(hours[0]);
  const close = timeToMinutes(hours[1]);
  const slots: Availability["slots"] = [];
  for (let m = open; m + durationMin <= close; m += p.default_slot_min) {
    const startIso = toIsoUtc(date, hhmm(m), tz);
    const start = new Date(startIso);
    const end = new Date(start.getTime() + durationMin * 60000);
    if (start.getTime() < Date.now()) continue; // past slots are not offered
    const clash = apptsOf(me.clinic_id).some(
      (a) =>
        a.doctor_id === doctorId &&
        isActive(a.status) &&
        new Date(a.start_time) < end &&
        new Date(a.end_time) > start
    );
    if (!clash) slots.push({ start_time: startIso, end_time: end.toISOString() });
  }
  return { date, timezone: tz, closed: false, slots };
}