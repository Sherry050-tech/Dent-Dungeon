// types/api.ts  (Phases 1 to 3)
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
  revenue: string | null;
  outstanding_balance: string | null;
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
export interface AppointmentFilters {
  from?: string; // ISO datetime with zone
  to?: string;
  doctor_id?: string;
  patient_id?: string;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}

export interface CreateAppointmentInput {
  patient_id: string;
  doctor_id: string;
  start_time: string;
  end_time: string;
  reason?: string | null;
  notes?: string | null;
}

export interface UpdateAppointmentInput {
  start_time?: string;
  end_time?: string;
  doctor_id?: string;
  reason?: string | null;
  notes?: string | null;
  status?: AppointmentStatus;
}

// data.conflicts of a 409 APPOINTMENT_CONFLICT. The patient name key is not fixed in the
// contract yet, so the UI reads either patient_name or patient.
export interface AppointmentConflict {
  id: string;
  start_time: string;
  end_time: string;
  patient_name?: string;
  patient?: string | { first_name: string; last_name: string };
}

export interface Availability {
  date: string;
  timezone: string;
  closed: boolean;
  slots: { start_time: string; end_time: string }[];
}

export interface CatalogFilters {
  search?: string;
  category?: string;
  is_active?: boolean;
  page?: number;
  limit?: number;
}

export interface CatalogInput {
  code: string;
  name: string;
  default_price: string;
  category?: string | null;
  description?: string | null;
  default_duration_min?: number | null;
  is_active?: boolean;
}
export type UpdateCatalogInput = Partial<CatalogInput>;

export interface StarterPackResult {
  created: number;
  skipped: number;
}

export interface CreateTreatmentInput {
  catalog_id: string;
  doctor_id: string;
  tooth_number?: number | null;
  surfaces?: string | null;
  price?: string;
  discount?: string;
  appointment_id?: string | null;
  notes?: string | null;
}

export interface UpdateTreatmentInput {
  status?: TreatmentStatus;
  price?: string;
  discount?: string;
  doctor_id?: string;
  tooth_number?: number | null;
  surfaces?: string | null;
  appointment_id?: string | null;
  notes?: string | null;
}

export interface AuditFilters {
  user_id?: string;
  entity_type?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}
export type ToothCondition =
  | "healthy"
  | "cavity"
  | "filled"
  | "crown"
  | "root_canal"
  | "extracted"
  | "missing"
  | "implant"
  | "bridge"
  | "fractured"
  | "impacted"
  | "other";

// One row of GET /patients/{id}/dental-chart: the latest entry for that tooth, or condition null if untouched.
export interface ChartTooth {
  tooth_number: number;
  condition: ToothCondition | null;
  surface: string | null;
  recorded_at: string | null;
}

export interface DentalChartEntry {
  id: string;
  patient_id: string;
  tooth_case_id: string | null;
  tooth_number: number;
  surface: string | null; // M O D B L I, or null = whole tooth
  condition: ToothCondition;
  notes: string | null;
  recorded_by: PersonRef;
  recorded_at: string;
}

export interface CreateChartEntryInput {
  tooth_number: number;
  surface?: string | null;
  condition: ToothCondition;
  notes?: string | null;
  tooth_case_id?: string | null;
}

export type ToothCaseStatus = "open" | "in_progress" | "resolved" | "closed";

export interface ToothCase {
  id: string;
  patient_id: string;
  tooth_number: number;
  title: string;
  status: ToothCaseStatus;
  diagnosis_notes: string | null;
  treatment_plan: string | null;
  created_by: PersonRef;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

// Images arrive in F19; the case detail already carries a minimal reference for the timeline.
export interface CaseImageRef {
  id: string;
  image_type: string;
  taken_at: string | null;
  notes: string | null;
  thumbnail_url?: string | null;
}

// The case detail endpoint returns a deliberately small treatment projection, not the full PatientTreatment.
export interface CaseTreatmentRef {
  id: string;
  status: string;
  price: string;
  tooth_number: number;
  surfaces: string | null; // canonical string such as "MOD", not an array
}

export interface ToothCaseDetail extends ToothCase {
  chart_entries: DentalChartEntry[];
  treatments: CaseTreatmentRef[];
  images: CaseImageRef[];
}

export interface CreateToothCaseInput {
  tooth_number: number;
  title: string;
  diagnosis_notes?: string | null;
  treatment_plan?: string | null;
}

export interface UpdateToothCaseInput {
  title?: string;
  status?: ToothCaseStatus;
  diagnosis_notes?: string | null;
  treatment_plan?: string | null;
}

export interface ToothCaseFilters {
  tooth_number?: number;
  status?: ToothCaseStatus;
}
export type DocumentType = "consent_form" | "prescription" | "lab_report" | "referral" | "insurance" | "other";

export interface PatientDocument {
  id: string;
  patient_id: string;
  type: DocumentType;
  title: string;
  original_filename?: string | null;
  mime_type: string;
  size_bytes: number;
  uploaded_by: PersonRef | null;
  created_at: string;
}

export type ImageType =
  | "xray_periapical"
  | "xray_bitewing"
  | "xray_panoramic"
  | "cbct"
  | "intraoral_photo"
  | "extraoral_photo"
  | "other";

export interface PatientImage {
  id: string;
  patient_id: string;
  tooth_case_id: string | null;
  image_type: ImageType;
  tooth_numbers: number[]; // from the patient_image_teeth join table; may be empty
  taken_at: string | null; // "2026-12-01"
  notes: string | null;
  mime_type: string;
  size_bytes: number;
  uploaded_by: PersonRef | null;
  created_at: string;
}

export interface DocumentFilters {
  type?: DocumentType;
  page?: number;
  limit?: number;
}

export interface ImageFilters {
  image_type?: ImageType;
  tooth_number?: number;
  page?: number;
  limit?: number;
}

export interface UploadDocumentInput {
  file: File;
  type: DocumentType;
  title: string;
}

export interface UploadImageInput {
  file: File;
  image_type: ImageType;
  tooth_numbers: number[];
  tooth_case_id?: string | null;
  taken_at?: string | null;
  notes?: string | null;
}

export interface UpdateImageInput {
  image_type?: ImageType;
  tooth_numbers?: number[];
  tooth_case_id?: string | null;
  taken_at?: string | null;
  notes?: string | null;
}
export type InvoiceStatus = "draft" | "issued" | "partially_paid" | "paid" | "void";
export type PaymentMethod = "cash" | "card" | "bank_transfer" | "mobile_wallet" | "other";

export interface InvoiceItem {
  id: string;
  patient_treatment_id: string | null;
  description: string;
  quantity: number;
  unit_price: string; // money is a string
  line_total: string;
}

export interface Payment {
  id: string;
  amount: string;
  method: PaymentMethod;
  reference: string | null;
  paid_at: string;
  received_by: PersonRef | null;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string; // "INV-2026-000123"
  patient: PersonRef & { patient_number?: string };
  status: InvoiceStatus;
  total: string;
  paid_amount: string;
  issued_at: string | null;
  due_date: string | null; // "2026-12-31"
  created_at: string;
}

export interface Invoice extends InvoiceListItem {
  subtotal: string;
  discount: string;
  notes: string | null;
  void_reason?: string | null;
  items: InvoiceItem[];
  payments: Payment[];
}

export interface CustomInvoiceLine {
  description: string;
  quantity: number;
  unit_price: string;
}

export interface CreateInvoiceInput {
  patient_id: string;
  treatment_ids?: string[];
  custom_items?: CustomInvoiceLine[];
  discount?: string;
  due_date?: string | null;
  notes?: string | null;
}

// Editing is allowed while the invoice is a draft only (else 400 INVOICE_LOCKED).
export interface UpdateInvoiceInput {
  discount?: string;
  due_date?: string | null;
  notes?: string | null;
}

export interface RecordPaymentInput {
  amount: string;
  method: PaymentMethod;
  reference?: string | null;
  paid_at?: string; // UTC ISO with Z
}

export interface InvoiceFilters {
  status?: InvoiceStatus;
  patient_id?: string;
  page?: number;
  limit?: number;
}
// APPEND this whole block to the bottom of types/api.ts  (Phase 4: AI assistant)

export type AiRole = "user" | "assistant" | "system";

export interface AiConversation {
  id: string;
  patient_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

// One citation under an assistant answer. Shape is an assumption to confirm with the backend (source_ref).
export type AiSourceKind = "document" | "chart_entry" | "treatment" | "tooth_case";

export interface AiSource {
  kind: AiSourceKind;
  id: string; // document id, chart entry id, treatment id or case id
  label: string; // "Lab report, p.2" or "Tooth 36 finding, 2026-10-02"
  page?: number | null;
  tooth_number?: number | null;
  case_id?: string | null;
}

export interface AiMessage {
  id: string;
  conversation_id: string;
  role: AiRole;
  content: string;
  sources: AiSource[];
  created_at: string;
}

export type IndexStatus = "pending" | "indexed" | "failed";
// Also add this optional field to the existing PatientDocument interface:
//   index_status?: IndexStatus;

// Note: treatments have no invoice_id. The link is invoice_items.patient_treatment_id (see InvoiceItem).
