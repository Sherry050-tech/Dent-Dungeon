// types/api.ts  (from Part 6 of the updated plan, plus StaffFilters)
export type Role = "admin" | "doctor" | "receptionist";

export interface User {
  id: string;
  clinic_id: string;
  first_name: string;
  last_name: string;
  email: string;
  role: Role;
  is_practitioner: boolean;
  is_active: boolean;
}

export interface Clinic {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
}

export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
  clinic: Clinic;
}

export interface MeResponse {
  user: User;
  clinic: Clinic;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface RegisterInput {
  clinic_name: string;
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  is_practitioner: boolean;
}

export interface CreateStaffInput {
  first_name: string;
  last_name: string;
  email: string;
  temporary_password: string;
  role: Role;
  is_practitioner: boolean;
}

export interface UpdateStaffInput {
  first_name?: string;
  last_name?: string;
  role?: Role;
  is_practitioner?: boolean;
  is_active?: boolean;
}

export interface StaffFilters {
  role?: Role;
  is_active?: boolean;
  page?: number;
  limit?: number;
}

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export type DayHours = [string, string] | null; // ["09:00","17:00"] or null = closed
export type WorkingHours = Record<Weekday, DayHours>;

export interface Preferences {
  currency: string;
  timezone: string;
  default_slot_min: number;
  working_hours: WorkingHours;
}

export interface ClinicSettings {
  clinic: Clinic;
  preferences: Preferences;
}

export interface ClinicSettingsPatch {
  clinic?: { name?: string; address?: string | null; phone?: string | null };
  preferences?: {
    currency?: string;
    timezone?: string;
    default_slot_min?: number;
    working_hours?: Partial<WorkingHours>;
  };
}
// APPEND this whole block to the bottom of types/api.ts  (Phase 2 shapes, Part 5 of the plan)

export type Gender = "male" | "female" | "other";

export interface Patient {
  id: string;
  clinic_id: string;
  patient_number: string; // "P-000123"
  first_name: string;
  last_name: string;
  gender: Gender | null;
  date_of_birth: string | null; // "1995-04-12"
  phone: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  allergies: string | null;
  medical_history: string | null;
  medications: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface PatientListItem {
  id: string;
  patient_number: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  date_of_birth: string | null;
  gender: Gender | null;
  last_visit: string | null;
  next_appointment: string | null;
}

export interface CreatePatientInput {
  first_name: string;
  last_name: string;
  gender?: Gender | null;
  date_of_birth?: string | null;
  phone?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  allergies?: string | null;
  medical_history?: string | null;
  medications?: string | null;
  notes?: string | null;
  confirm_duplicate?: boolean;
}

export type UpdatePatientInput = Partial<Omit<CreatePatientInput, "confirm_duplicate">>;

export interface PatientFilters {
  search?: string;
  page?: number;
  limit?: number;
}

export interface DuplicateMatch {
  id: string;
  patient_number: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  date_of_birth: string | null;
}

export interface PersonRef {
  id: string;
  first_name: string;
  last_name: string;
}

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "no_show";

export interface Appointment {
  id: string;
  patient: PersonRef & { patient_number: string; phone: string | null };
  doctor: PersonRef;
  start_time: string; // UTC, ends with Z
  end_time: string;
  status: AppointmentStatus;
  reason: string | null;
  notes: string | null;
  cancelled_reason: string | null;
}

export type TreatmentStatus = "planned" | "in_progress" | "completed" | "cancelled";

export interface CatalogItem {
  id: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  default_price: string; // money is a string
  default_duration_min: number | null;
  is_active: boolean;
}

export interface PatientTreatment {
  id: string;
  patient_id: string;
  catalog: { id: string; code: string; name: string };
  doctor: PersonRef;
  appointment_id: string | null;
  tooth_number: number | null;
  surfaces: string | null;
  status: TreatmentStatus;
  price: string;
  discount: string;
  net_price: string;
  notes: string | null;
  performed_at: string | null;
  created_at: string;
}

export interface PatientSummary {
  patient: Patient;
  upcoming_appointments: Appointment[];
  active_treatments: PatientTreatment[];
}

export interface DashboardSummary {
  today: {
    date: string;
    appointments_total: number;
    appointments_completed: number;
    appointments_remaining: number;
    new_patients: number;
  };
  upcoming_appointments: Appointment[];
  recent_patients: Pick<Patient, "id" | "patient_number" | "first_name" | "last_name" | "created_at">[];
  revenue: null;
  outstanding_balance: null;
}

export interface AuditEntry {
  id: string;
  created_at: string;
  user: PersonRef | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: { fields?: string[]; from?: string; to?: string } | null;
}
