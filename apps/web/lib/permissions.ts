// lib/permissions.ts  (Phase 2 + Phase 3)
import type { User } from "@/types/api";

export type Action =
  | "staff.manage"
  | "settings.edit"
  | "patients.delete"
  | "catalog.edit"
  | "treatments.write"
  | "audit.view"
  | "chart.write"
  | "cases.write";

// Mirrors the backend. The server enforces it too; this only decides what the UI shows.
export function can(user: User | null | undefined, action: Action): boolean {
  if (!user) return false;
  switch (action) {
    case "staff.manage":
    case "settings.edit":
    case "patients.delete":
    case "catalog.edit":
    case "audit.view":
      return user.role === "admin";
    case "treatments.write":
    case "chart.write":
      // admin, doctor, or anyone flagged as a practitioner. Receptionists are read only.
      return user.role === "admin" || user.role === "doctor" || user.is_practitioner;
    case "cases.write":
      // the contract says admin and doctor
      return user.role === "admin" || user.role === "doctor";
  }
}

/** Admin and receptionist edit any appointment; a doctor only their own. */
export function canEditAppointment(
  user: User | null | undefined,
  appointment: { doctor: { id: string } }
): boolean {
  if (!user) return false;
  if (user.role === "admin" || user.role === "receptionist") return true;
  return appointment.doctor.id === user.id;
}

// "Can treat patients" = a doctor, or anyone flagged is_practitioner (for example a solo owner).
export const treatsPatients = (u: User) =>
  u.role === "doctor" || u.is_practitioner;

export const fullName = (u: Pick<User, "first_name" | "last_name">) =>
  `${u.first_name} ${u.last_name}`;