// features/dashboard/api.ts  (dashboard summary and the audit log)
import { api } from "@/lib/api";
import { mockListAudit } from "@/lib/mocks-audit";
import { mockDashboardSummary } from "@/lib/mocks-dashboard";
import type { AuditEntry, AuditFilters, DashboardSummary, Paginated } from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function getDashboardSummary(): Promise<DashboardSummary> {
  if (USE_MOCKS) return mockDashboardSummary();
  return api<DashboardSummary>("/dashboard/summary");
}

export function listAuditLogs(f: AuditFilters = {}): Promise<Paginated<AuditEntry>> {
  if (USE_MOCKS) return mockListAudit(f);
  const qs = new URLSearchParams();
  if (f.user_id) qs.set("user_id", f.user_id);
  if (f.entity_type) qs.set("entity_type", f.entity_type);
  if (f.action) qs.set("action", f.action);
  if (f.from) qs.set("from", f.from);
  if (f.to) qs.set("to", f.to);
  if (f.page) qs.set("page", String(f.page));
  if (f.limit) qs.set("limit", String(f.limit));
  const query = qs.toString();
  return api<Paginated<AuditEntry>>(`/audit-logs${query ? `?${query}` : ""}`);
}