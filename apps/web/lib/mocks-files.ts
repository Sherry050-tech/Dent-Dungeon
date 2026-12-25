// lib/mocks-dashboard.ts
// Fake dashboard summary (Part 5.6), computed from the other mocks, in the clinic's time zone.
import { current, delay, prefs } from "./mocks";
import { allAppointments } from "./mocks-appointments";
import { billingFigures } from "./mocks-billing";
import { patientsOf } from "./mocks-patients";
import { addDaysKey, dateKeyInTz, startOfDayUtc } from "./tz";
import type { DashboardSummary } from "@/types/api";

export async function mockDashboardSummary(): Promise<DashboardSummary> {
  await delay();
  const me = current();
  const tz = prefs.get(me.clinic_id)?.timezone ?? "Asia/Karachi";
  const todayKey = dateKeyInTz(new Date(), tz);
  const dayStart = startOfDayUtc(todayKey, tz).getTime();
  const dayEnd = startOfDayUtc(addDaysKey(todayKey, 1), tz).getTime();

  // Doctors see their own schedule; admin and receptionist see the whole clinic.
  let appts = allAppointments(me.clinic_id);
  if (me.role === "doctor") appts = appts.filter((a) => a.doctor.id === me.id);

  const today = appts.filter((a) => {
    const t = new Date(a.start_time).getTime();
    return t >= dayStart && t < dayEnd;
  });
  const now = Date.now();
  const upcoming = appts
    .filter(
      (a) =>
        new Date(a.end_time).getTime() >= now &&
        (a.status === "scheduled" || a.status === "confirmed")
    )
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
    .slice(0, 5);

  const patients = patientsOf(me.clinic_id).filter((p) => !p.deleted_at);
  const recent = [...patients]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5)
    .map((p) => ({
      id: p.id,
      patient_number: p.patient_number,
      first_name: p.first_name,
      last_name: p.last_name,
      created_at: p.created_at,
    }));

  return {
    today: {
      date: todayKey,
      appointments_total: today.length,
      appointments_completed: today.filter((a) => a.status === "completed").length,
      appointments_remaining: today.filter(
        (a) => a.status === "scheduled" || a.status === "confirmed" || a.status === "in_progress"
      ).length,
      new_patients: patients.filter((p) => new Date(p.created_at).getTime() >= dayStart).length,
    },
    upcoming_appointments: upcoming,
    recent_patients: recent,
    // Doctors do not see money (Phase 2 money-visibility rule). Admin and receptionist see real figures.
    revenue: me.role === "doctor" ? null : billingFigures(me.clinic_id).revenue,
    outstanding_balance: me.role === "doctor" ? null : billingFigures(me.clinic_id).outstanding,
  };
}
