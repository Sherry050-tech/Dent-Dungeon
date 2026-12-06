// features/patients/schemas.ts
// Same rules as Part 5.2. The server is still the authority: its errors are mapped too.
import { z } from "zod";
import type {
  CreatePatientInput,
  Gender,
  Patient,
  UpdatePatientInput,
} from "@/types/api";

const PHONE_RE = /^[0-9 +\-()]{7,20}$/;

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const optionalPhone = z
  .string()
  .trim()
  .refine((v) => v === "" || PHONE_RE.test(v), "Enter a valid phone number");

const optionalDob = z
  .string()
  .refine(
    (v) => v === "" || (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= "1900-01-01" && v <= todayISO()),
    "Enter a valid date of birth"
  );

const longText = z.string().max(5000, "Use up to 5000 characters");

export const patientFormSchema = z.object({
  first_name: z.string().trim().min(1, "Enter a first name").max(80, "Use up to 80 characters"),
  last_name: z.string().trim().min(1, "Enter a last name").max(80, "Use up to 80 characters"),
  gender: z.enum(["", "male", "female", "other"]),
  date_of_birth: optionalDob,
  phone: optionalPhone,
  emergency_contact_name: z.string().trim().max(120, "Use up to 120 characters"),
  emergency_contact_phone: optionalPhone,
  allergies: longText,
  medical_history: longText,
  medications: longText,
  notes: longText,
});
export type PatientFormValues = z.infer<typeof patientFormSchema>;

export const quickAddSchema = patientFormSchema.pick({
  first_name: true,
  last_name: true,
  phone: true,
  date_of_birth: true,
});
export type QuickAddValues = z.infer<typeof quickAddSchema>;

export const EMPTY_PATIENT_FORM: PatientFormValues = {
  first_name: "",
  last_name: "",
  gender: "",
  date_of_birth: "",
  phone: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  allergies: "",
  medical_history: "",
  medications: "",
  notes: "",
};

export const PATIENT_FIELD_NAMES = Object.keys(EMPTY_PATIENT_FORM);

export function toFormValues(p: Patient): PatientFormValues {
  return {
    first_name: p.first_name,
    last_name: p.last_name,
    gender: p.gender ?? "",
    date_of_birth: p.date_of_birth ?? "",
    phone: p.phone ?? "",
    emergency_contact_name: p.emergency_contact_name ?? "",
    emergency_contact_phone: p.emergency_contact_phone ?? "",
    allergies: p.allergies ?? "",
    medical_history: p.medical_history ?? "",
    medications: p.medications ?? "",
    notes: p.notes ?? "",
  };
}

// Create: leave empty optional fields out.
export function toCreateInput(v: Partial<PatientFormValues>): CreatePatientInput {
  const input: CreatePatientInput = {
    first_name: (v.first_name ?? "").trim(),
    last_name: (v.last_name ?? "").trim(),
  };
  if (v.gender) input.gender = v.gender as Gender;
  const optional = [
    "date_of_birth",
    "phone",
    "emergency_contact_name",
    "emergency_contact_phone",
    "allergies",
    "medical_history",
    "medications",
    "notes",
  ] as const;
  for (const key of optional) {
    const value = (v[key] ?? "").trim();
    if (value !== "") input[key] = value;
  }
  return input;
}

// Update: an empty optional field is sent as null so the server clears it.
export function toUpdateInput(v: PatientFormValues): UpdatePatientInput {
  const orNull = (s: string) => (s.trim() === "" ? null : s.trim());
  return {
    first_name: v.first_name.trim(),
    last_name: v.last_name.trim(),
    gender: v.gender === "" ? null : (v.gender as Gender),
    date_of_birth: orNull(v.date_of_birth),
    phone: orNull(v.phone),
    emergency_contact_name: orNull(v.emergency_contact_name),
    emergency_contact_phone: orNull(v.emergency_contact_phone),
    allergies: orNull(v.allergies),
    medical_history: orNull(v.medical_history),
    medications: orNull(v.medications),
    notes: orNull(v.notes),
  };
}