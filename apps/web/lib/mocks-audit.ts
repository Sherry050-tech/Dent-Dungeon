// lib/mocks-audit.ts
// Fake audit log. Other mocks call recordAudit() so the Audit page has something to show.
import { ApiError } from "./api";
import { current, delay, users } from "./mocks";
import type { AuditEntry, AuditFilters, Paginated } from "@/types/api";

type Rec = AuditEntry & { clinic_id: string };
const store: Rec[] = [];
let seeded = false;

function ref(userId: string | null) {
  const u = users.find((x) => x.id === userId);
  return u ? { id: u.id, first_name: u.first_name, last_name: u.last_name } : null;
}

function seed() {
  if (seeded) return;
  seeded = true;
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const rows: [number, string, string, string | null, AuditEntry["details"]][] = [
    [30, "u-1", "auth.login", null, null],
    [28, "u-1", "settings.update", "settings", { fields: ["working_hours"] }],
    [26, "u-3", "patient.create", "patient", null],
    [25, "u-3", "patient.update", "patient", { fields: ["phone", "allergies"] }],
    [24, "u-2", "appointment.status", "appointment", { from: "scheduled", to: "in_progress" }],
    [22, "u-2", "treatment.create", "treatment", null],
  ];
  for (const [h, userId, action, entity, details] of rows) {
    store.push({
      id: crypto.randomUUID(),
      clinic_id: "clinic-1",
      created_at: hoursAgo(h),
      user: ref(userId),
      action,
      entity_type: entity,
      entity_id: null,
      details,
    });
  }
}

export function recordAudit(
  clinicId: string,
  userId: string | null,
  action: string,
  entityType: string | null,
  entityId: string | null,
  details: AuditEntry["details"] = null
) {
  seed();
  store.push({
    id: crypto.randomUUID(),
    clinic_id: clinicId,
    created_at: new Date().toISOString(),
    user: ref(userId),
    action,
    entity_type: entityType,
    entity_id: entityId,
    details,
  });
}

export async function mockListAudit(f: AuditFilters = {}): Promise<Paginated<AuditEntry>> {
  await delay();
  const me = current();
  if (me.role !== "admin") throw new ApiError(403, "FORBIDDEN", "You do not have permission");
  seed();
  let items = store.filter((e) => e.clinic_id === me.clinic_id);
  if (f.user_id) items = items.filter((e) => e.user?.id === f.user_id);
  if (f.action) items = items.filter((e) => e.action === f.action);
  if (f.entity_type) items = items.filter((e) => e.entity_type === f.entity_type);
  if (f.from) items = items.filter((e) => e.created_at >= f.from!);
  if (f.to) items = items.filter((e) => e.created_at < f.to!);
  items.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const page = f.page ?? 1;
  const limit = f.limit ?? 20;
  return {
    items: items.slice((page - 1) * limit, page * limit).map((e) => {
      const { clinic_id, ...rest } = e;
      void clinic_id;
      return rest;
    }),
    total: items.length,
    page,
    limit,
  };
}