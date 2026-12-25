// lib/mocks-chart.ts
// Fake dental chart + tooth cases (Part 4.1 and 4.2). In memory, per clinic, resets on reload.
import { ApiError } from "./api";
import { current, delay, fail, users } from "./mocks";
import { recordAudit } from "./mocks-audit";
import { patientsOf } from "./mocks-patients";
import { mockListTreatments } from "./mocks-treatments";
import { ADULT_QUADRANTS, isValidTooth, normalizeSurfaces } from "@/features/treatments/tooth";
import type {
  ChartTooth,
  CreateChartEntryInput,
  CreateToothCaseInput,
  DentalChartEntry,
  ToothCase,
  ToothCaseDetail,
  ToothCaseFilters,
  ToothCaseStatus,
  ToothCondition,
  UpdateToothCaseInput,
} from "@/types/api";

const CONDITIONS: ToothCondition[] = [
  "healthy", "cavity", "filled", "crown", "root_canal", "extracted",
  "missing", "implant", "bridge", "fractured", "impacted", "other",
];
const ALL_TEETH = [
  ...ADULT_QUADRANTS.upperRight.teeth, ...ADULT_QUADRANTS.upperLeft.teeth,
  ...ADULT_QUADRANTS.lowerLeft.teeth, ...ADULT_QUADRANTS.lowerRight.teeth,
].sort((a, b) => a - b);

const entries = new Map<string, DentalChartEntry[]>();
const cases = new Map<string, ToothCase[]>();
const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function ref(userId: string) {
  const u = users.find((x) => x.id === userId)!;
  return { id: u.id, first_name: u.first_name, last_name: u.last_name };
}

function seed(clinicId: string) {
  if (entries.has(clinicId)) return;
  const e: DentalChartEntry[] = [];
  const c: ToothCase[] = [];
  if (clinicId === "clinic-1") {
    const pid = "clinic-1-p-1";
    const caseId = "case-1";
    c.push({
      id: caseId, patient_id: pid, tooth_number: 36, title: "Tooth 36 root canal",
      status: "in_progress",
      diagnosis_notes: "Deep caries reaching the pulp. Pain on hot and cold, lingering.",
      treatment_plan: "Root canal in two visits, then a crown.",
      created_by: ref("u-2"), created_at: ago(40), updated_at: ago(3), closed_at: null,
    });
    const add = (tooth: number, surface: string | null, condition: ToothCondition, notes: string | null, days: number, tc: string | null = null) =>
      e.push({
        id: crypto.randomUUID(), patient_id: pid, tooth_case_id: tc, tooth_number: tooth,
        surface, condition, notes, recorded_by: ref("u-2"), recorded_at: ago(days),
      });
    add(36, "O", "filled", "Composite filling placed.", 400);
    add(36, "O", "cavity", "Recurrent decay under the old filling.", 40, caseId);
    add(36, null, "root_canal", "Canal treatment started.", 3, caseId);
    add(18, null, "missing", "Wisdom tooth missing, as reported by the patient.", 200);
    add(46, null, "crown", "Ceramic crown, 2023.", 300);
    add(14, "MO", "cavity", null, 1);
  }
  entries.set(clinicId, e);
  cases.set(clinicId, c);
}

const entriesOf = (clinicId: string) => (seed(clinicId), entries.get(clinicId)!);
const casesOf = (clinicId: string) => (seed(clinicId), cases.get(clinicId)!);

function checkPatient(clinicId: string, patientId: string) {
  if (!patientsOf(clinicId).some((p) => p.id === patientId && !p.deleted_at)) {
    throw new ApiError(404, "NOT_FOUND", "Patient not found");
  }
}
function requireChartWrite(me: { role: string; is_practitioner: boolean }) {
  if (!(me.role === "admin" || me.role === "doctor" || me.is_practitioner)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  }
}
function requireCaseWrite(me: { role: string }) {
  if (!(me.role === "admin" || me.role === "doctor")) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  }
}
const locked = (s: ToothCaseStatus) => s === "resolved" || s === "closed";
const newestFirst = (a: DentalChartEntry, b: DentalChartEntry) => b.recorded_at.localeCompare(a.recorded_at);

function findCase(clinicId: string, patientId: string, caseId: string): ToothCase {
  const c = casesOf(clinicId).find((x) => x.id === caseId && x.patient_id === patientId);
  if (!c) throw new ApiError(404, "NOT_FOUND", "Case not found");
  return c;
}

export async function mockGetChart(patientId: string): Promise<ChartTooth[]> {
  await delay();
  const me = current();
  checkPatient(me.clinic_id, patientId);
  const mine = entriesOf(me.clinic_id).filter((x) => x.patient_id === patientId).sort(newestFirst);
  return ALL_TEETH.map((n) => {
    const latest = mine.find((x) => x.tooth_number === n);
    return {
      tooth_number: n,
      condition: latest?.condition ?? null,
      surface: latest?.surface ?? null,
      recorded_at: latest?.recorded_at ?? null,
    };
  });
}

export async function mockChartHistory(patientId: string, tooth?: number): Promise<DentalChartEntry[]> {
  await delay(150);
  const me = current();
  checkPatient(me.clinic_id, patientId);
  return entriesOf(me.clinic_id)
    .filter((x) => x.patient_id === patientId && (tooth === undefined || x.tooth_number === tooth))
    .sort(newestFirst);
}

export async function mockAddEntry(patientId: string, input: CreateChartEntryInput): Promise<DentalChartEntry> {
  await delay();
  const me = current();
  requireChartWrite(me);
  checkPatient(me.clinic_id, patientId);
  if (!isValidTooth(input.tooth_number) || input.tooth_number > 48) fail({ tooth_number: "Enter a valid FDI tooth number" });
  if (!CONDITIONS.includes(input.condition)) fail({ condition: "Choose a condition" });
  const s = normalizeSurfaces(input.tooth_number, input.surface ?? "");
  if (!s.ok) fail({ surface: s.error });
  if (s.value && s.value.length > 1) fail({ surface: "Choose one surface at a time" });
  if (input.tooth_case_id) {
    const c = casesOf(me.clinic_id).find((x) => x.id === input.tooth_case_id && x.patient_id === patientId);
    if (!c) fail({ tooth_case_id: "Case not found" });
    if (c.tooth_number !== input.tooth_number) fail({ tooth_case_id: "That case is for a different tooth" });
    if (locked(c.status)) throw new ApiError(400, "TOOTH_CASE_LOCKED", "This case is closed. Reopen it to add findings.");
  }
  const entry: DentalChartEntry = {
    id: crypto.randomUUID(),
    patient_id: patientId,
    tooth_case_id: input.tooth_case_id ?? null,
    tooth_number: input.tooth_number,
    surface: s.value,
    condition: input.condition,
    notes: input.notes?.trim() || null,
    recorded_by: ref(me.id),
    recorded_at: new Date().toISOString(),
  };
  entriesOf(me.clinic_id).push(entry); // append only: history rows are never edited or deleted
  recordAudit(me.clinic_id, me.id, "chart.entry_add", "dental_chart", entry.id, { fields: [String(entry.tooth_number)] });
  return entry;
}

export async function mockListCases(patientId: string, f: ToothCaseFilters = {}): Promise<ToothCase[]> {
  await delay(150);
  const me = current();
  checkPatient(me.clinic_id, patientId);
  return casesOf(me.clinic_id)
    .filter((c) => c.patient_id === patientId && (!f.tooth_number || c.tooth_number === f.tooth_number) && (!f.status || c.status === f.status))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function mockCreateCase(patientId: string, input: CreateToothCaseInput): Promise<ToothCase> {
  await delay();
  const me = current();
  requireCaseWrite(me);
  checkPatient(me.clinic_id, patientId);
  const f: Record<string, string> = {};
  if (!isValidTooth(input.tooth_number) || input.tooth_number > 48) f.tooth_number = "Enter a valid FDI tooth number";
  if (!input.title.trim()) f.title = "Enter a title";
  if (input.title.length > 180) f.title = "Title must be 180 characters or fewer";
  if (Object.keys(f).length) fail(f);
  const now = new Date().toISOString();
  const c: ToothCase = {
    id: crypto.randomUUID(),
    patient_id: patientId,
    tooth_number: input.tooth_number,
    title: input.title.trim(),
    status: "open",
    diagnosis_notes: input.diagnosis_notes?.trim() || null,
    treatment_plan: input.treatment_plan?.trim() || null,
    created_by: ref(me.id),
    created_at: now,
    updated_at: now,
    closed_at: null,
  };
  casesOf(me.clinic_id).push(c);
  recordAudit(me.clinic_id, me.id, "tooth_case.create", "tooth_case", c.id);
  return c;
}

export async function mockGetCase(patientId: string, caseId: string): Promise<ToothCaseDetail> {
  await delay();
  const me = current();
  checkPatient(me.clinic_id, patientId);
  const c = findCase(me.clinic_id, patientId, caseId);
  // Mock shortcut: the real API returns treatments linked to the case; here we use the same tooth.
  // Same small projection as the real endpoint: id, status, price, tooth_number, surfaces.
  const treatments = (await mockListTreatments(patientId))
    .filter((t) => t.tooth_number === c.tooth_number)
    .map((t) => ({ id: t.id, status: t.status, price: t.net_price, tooth_number: t.tooth_number as number, surfaces: t.surfaces }));
  return {
    ...c,
    chart_entries: entriesOf(me.clinic_id).filter((x) => x.tooth_case_id === c.id).sort(newestFirst),
    treatments,
    images: [],
  };
}

export async function mockUpdateCase(patientId: string, caseId: string, patch: UpdateToothCaseInput): Promise<ToothCase> {
  await delay();
  const me = current();
  requireCaseWrite(me);
  checkPatient(me.clinic_id, patientId);
  const c = findCase(me.clinic_id, patientId, caseId);
  const editsContent = patch.title !== undefined || patch.diagnosis_notes !== undefined || patch.treatment_plan !== undefined;
  if (locked(c.status) && editsContent && (!patch.status || locked(patch.status))) {
    throw new ApiError(400, "TOOTH_CASE_LOCKED", "This case is closed. Reopen it to edit.");
  }
  if (patch.title !== undefined) {
    if (!patch.title.trim()) fail({ title: "Enter a title" });
    c.title = patch.title.trim();
  }
  if (patch.diagnosis_notes !== undefined) c.diagnosis_notes = patch.diagnosis_notes?.trim() || null;
  if (patch.treatment_plan !== undefined) c.treatment_plan = patch.treatment_plan?.trim() || null;
  if (patch.status && patch.status !== c.status) {
    const from = c.status;
    c.status = patch.status;
    c.closed_at = patch.status === "closed" ? new Date().toISOString() : null;
    recordAudit(me.clinic_id, me.id, "tooth_case.status", "tooth_case", c.id, { from, to: patch.status });
  } else {
    recordAudit(me.clinic_id, me.id, "tooth_case.update", "tooth_case", c.id, { fields: Object.keys(patch) });
  }
  c.updated_at = new Date().toISOString();
  return { ...c };
}
