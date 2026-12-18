
// features/appointments/api.ts
import { api } from "@/lib/api";
import * as mocks from "@/lib/mocks-appointments";
import type {
  Appointment,
  AppointmentFilters,
  Availability,
  CreateAppointmentInput,
  Paginated,
  UpdateAppointmentInput,
} from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function listAppointments(f: AppointmentFilters): Promise<Paginated<Appointment>> {
  if (USE_MOCKS) return mocks.mockListAppointments(f);

  const qs = new URLSearchParams();
  if (f.from) qs.set("from", f.from);
  if (f.to) qs.set("to", f.to);
  if (f.doctor_id) qs.set("doctor_id", f.doctor_id);
  if (f.patient_id) qs.set("patient_id", f.patient_id);
  if (f.status) qs.set("status", f.status);
  if (f.page) qs.set("page", String(f.page));
  if (f.limit) qs.set("limit", String(Math.min(f.limit, 100)));

  return api<Paginated<Appointment>>(`/appointments?${qs.toString()}`);
}

export function listPatientAppointments(
  patientId: string,
  page = 1,
  limit = 20
): Promise<Paginated<Appointment>> {
  if (USE_MOCKS) return mocks.mockPatientAppointments(patientId, page, limit);

  const qs = new URLSearchParams({
    patient_id: patientId,
    page: String(page),
    limit: String(Math.min(limit, 100)),
  });

  return api<Paginated<Appointment>>(`/appointments?${qs.toString()}`);
}

export function getAppointment(id: string): Promise<Appointment> {
  if (USE_MOCKS) return mocks.mockGetAppointment(id);
  return api<Appointment>(`/appointments/${id}`);
}

export function createAppointment(input: CreateAppointmentInput): Promise<Appointment> {
  if (USE_MOCKS) return mocks.mockCreateAppointment(input);
  return api<Appointment>("/appointments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateAppointment(
  id: string,
  patch: UpdateAppointmentInput
): Promise<Appointment> {
  if (USE_MOCKS) return mocks.mockUpdateAppointment(id, patch);
  return api<Appointment>(`/appointments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export function cancelAppointment(
  id: string,
  cancelledReason?: string
): Promise<Appointment> {
  if (USE_MOCKS) return mocks.mockCancelAppointment(id, cancelledReason);
  return api<Appointment>(`/appointments/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ cancelled_reason: cancelledReason || undefined }),
  });
}

export function getAvailability(
  doctorId: string,
  date: string,
  durationMin: number
): Promise<Availability> {
  if (USE_MOCKS) return mocks.mockAvailability(doctorId, date, durationMin);

  const qs = new URLSearchParams({
    doctor_id: doctorId,
    date,
    duration_min: String(durationMin),
  });

  return api<Availability>(`/appointments/availability?${qs.toString()}`);
}
