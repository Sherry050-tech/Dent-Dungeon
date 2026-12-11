// lib/mocks-catalog.ts
// Fake treatment price list (Part 5.3), including the starter pack.
// clinic-1 starts with 6 items (so the starter pack reports "skipped"); clinic-2 starts empty
// (so you can see the empty state with the starter pack button).
import { ApiError } from "./api";
import { current, delay, fail } from "./mocks";
import { recordAudit } from "./mocks-audit";
import type {
  CatalogFilters,
  CatalogInput,
  CatalogItem,
  Paginated,
  StarterPackResult,
  UpdateCatalogInput,
} from "@/types/api";

type Starter = [code: string, name: string, price: number, category: string, minutes: number | null];

export const STARTER_PACK: Starter[] = [
  ["CHK", "Consultation", 1000, "Diagnostic", 20],
  ["SCL", "Scaling and polishing", 3000, "Preventive", 40],
  ["FIL", "Filling (composite)", 4000, "Restorative", 40],
  ["PUL", "Pulpotomy", 5000, "Endodontics", 45],
  ["RCT-A", "Root canal front", 12000, "Endodontics", 60],
  ["RCT-M", "Root canal molar", 18000, "Endodontics", 90],
  ["EXT-S", "Extraction simple", 2500, "Surgery", 30],
  ["EXT-X", "Extraction surgical", 8000, "Surgery", 60],
  ["CRN-P", "Crown porcelain", 15000, "Prosthodontics", 60],
  ["CRN-Z", "Crown zirconia", 25000, "Prosthodontics", 60],
  ["BRG", "Bridge per unit", 15000, "Prosthodontics", 60],
  ["DEN-P", "Partial denture", 20000, "Prosthodontics", 45],
  ["DEN-C", "Complete denture", 40000, "Prosthodontics", 60],
  ["WHT", "Teeth whitening", 15000, "Cosmetic", 60],
  ["XR-P", "X-ray periapical", 500, "Diagnostic", 10],
  ["XR-O", "X-ray OPG", 2500, "Diagnostic", 15],
  ["FLU", "Fluoride application", 1500, "Preventive", 20],
  ["SEA", "Fissure sealant", 1500, "Preventive", 20],
  ["ORT-C", "Orthodontic consultation", 2000, "Orthodontics", 30],
  ["ORT-M", "Braces (metal)", 100000, "Orthodontics", 90],
  ["IMP", "Dental implant", 120000, "Surgery", 90],
];

const store = new Map<string, CatalogItem[]>();

export const catalogId = (clinicId: string, code: string) => `c-${clinicId}-${code}`;

function fromStarter(clinicId: string, s: Starter): CatalogItem {
  return {
    id: catalogId(clinicId, s[0]),
    code: s[0],
    name: s[1],
    category: s[3],
    description: null,
    default_price: s[2].toFixed(2),
    default_duration_min: s[4],
    is_active: true,
  };
}

export function catalogOf(clinicId: string): CatalogItem[] {
  if (!store.has(clinicId)) {
    const initial =
      clinicId === "clinic-1"
        ? STARTER_PACK.filter((s) => ["CHK", "SCL", "FIL", "RCT-M", "EXT-S", "XR-P"].includes(s[0])).map((s) =>
            fromStarter(clinicId, s)
          )
        : [];
    store.set(clinicId, initial);
  }
  return store.get(clinicId)!;
}

function requireAdmin(role: string) {
  if (role !== "admin") throw new ApiError(403, "FORBIDDEN", "You do not have permission");
}

function validate(input: UpdateCatalogInput, creating: boolean) {
  const f: Record<string, string> = {};
  if (creating || input.code !== undefined) {
    if (!input.code?.trim()) f.code = "Code is required";
    else if (input.code.trim().length > 20) f.code = "Use up to 20 characters";
  }
  if (creating || input.name !== undefined) {
    if (!input.name?.trim()) f.name = "Name is required";
  }
  if (creating || input.default_price !== undefined) {
    if (!/^\d+(\.\d{1,2})?$/.test(input.default_price ?? "")) f.default_price = "Enter a price such as 2500.00";
  }
  if (input.default_duration_min != null) {
    if (input.default_duration_min < 5 || input.default_duration_min > 480) {
      f.default_duration_min = "Duration must be between 5 and 480 minutes";
    }
  }
  if (Object.keys(f).length) fail(f);
}

export async function mockListCatalog(f: CatalogFilters = {}): Promise<Paginated<CatalogItem>> {
  await delay();
  const me = current();
  let items = [...catalogOf(me.clinic_id)];
  if (f.search?.trim()) {
    const q = f.search.trim().toLowerCase();
    items = items.filter((i) => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q));
  }
  if (f.category) items = items.filter((i) => i.category === f.category);
  if (f.is_active !== undefined) items = items.filter((i) => i.is_active === f.is_active);
  items.sort(
    (a, b) => (a.category ?? "").localeCompare(b.category ?? "") || a.name.localeCompare(b.name)
  );
  const page = f.page ?? 1;
  const limit = f.limit ?? 50;
  return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit };
}

export async function mockCreateCatalogItem(input: CatalogInput): Promise<CatalogItem> {
  await delay();
  const me = current();
  requireAdmin(me.role);
  validate(input, true);
  const code = input.code.trim().toUpperCase();
  const list = catalogOf(me.clinic_id);
  if (list.some((i) => i.code === code)) {
    throw new ApiError(409, "CATALOG_CODE_TAKEN", "That code is already used", {
      code: "This code is already used in your price list.",
    });
  }
  const item: CatalogItem = {
    id: crypto.randomUUID(),
    code,
    name: input.name.trim(),
    category: input.category?.trim() || null,
    description: input.description?.trim() || null,
    default_price: Number(input.default_price).toFixed(2),
    default_duration_min: input.default_duration_min ?? null,
    is_active: input.is_active ?? true,
  };
  list.push(item);
  recordAudit(me.clinic_id, me.id, "catalog.create", "catalog", item.id);
  return item;
}

export async function mockUpdateCatalogItem(id: string, patch: UpdateCatalogInput): Promise<CatalogItem> {
  await delay();
  const me = current();
  requireAdmin(me.role);
  const item = catalogOf(me.clinic_id).find((i) => i.id === id);
  if (!item) throw new ApiError(404, "NOT_FOUND", "Treatment not found");
  validate(patch, false);
  if (patch.name !== undefined) item.name = patch.name.trim();
  if (patch.category !== undefined) item.category = patch.category?.trim() || null;
  if (patch.description !== undefined) item.description = patch.description?.trim() || null;
  if (patch.default_price !== undefined) item.default_price = Number(patch.default_price).toFixed(2);
  if (patch.default_duration_min !== undefined) item.default_duration_min = patch.default_duration_min;
  if (patch.is_active !== undefined) item.is_active = patch.is_active;
  recordAudit(me.clinic_id, me.id, "catalog.update", "catalog", item.id, { fields: Object.keys(patch) });
  return item;
}

export async function mockStarterPack(): Promise<StarterPackResult> {
  await delay();
  const me = current();
  requireAdmin(me.role);
  const list = catalogOf(me.clinic_id);
  let created = 0;
  let skipped = 0;
  for (const s of STARTER_PACK) {
    if (list.some((i) => i.code === s[0])) skipped += 1;
    else {
      list.push(fromStarter(me.clinic_id, s));
      created += 1;
    }
  }
  recordAudit(me.clinic_id, me.id, "catalog.starter_pack", "catalog", null);
  return { created, skipped };
}