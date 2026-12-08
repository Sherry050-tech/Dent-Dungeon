// app/(app)/audit/page.tsx  (admin only)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequireCan } from "@/components/auth/require-can";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { listAuditLogs } from "@/features/dashboard/api";
import { useClinicFormat } from "@/features/settings/hooks";
import { queryKeys } from "@/lib/query-keys";
import type { AuditEntry } from "@/types/api";

const LIMIT = 25;
const ENTITIES = ["patient", "appointment", "treatment", "settings", "user"];
const ALL = "all";

function describe(e: AuditEntry): string {
  const d = e.details;
  if (!d) return "";
  if (d.from && d.to) return `${d.from} → ${d.to}`;
  if (d.fields?.length) return `Changed: ${d.fields.join(", ")}`;
  return "";
}

function AuditScreen() {
  const fmt = useClinicFormat();
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState(ALL);
  const filters = { entity_type: entity === ALL ? undefined : entity, page, limit: LIMIT };
  const q = useQuery({ queryKey: queryKeys.audit(filters), queryFn: () => listAuditLogs(filters) });

  return (
    <div>
      <PageHeader title="Audit log" subtitle="Who did what, and when. Read only." />
      <div className="mb-4 max-w-[220px]">
        <Select value={entity} onValueChange={(v) => { setEntity(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by record type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All records</SelectItem>
            {ENTITIES.map((e) => <SelectItem key={e} value={e}>{e[0].toUpperCase() + e.slice(1)}s</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {q.isPending ? (
        <div className="space-y-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={ScrollText} title="No activity yet" description="Changes made in the clinic will be listed here." />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">When</th>
                  <th className="px-4 py-3 font-medium">User</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.items.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-4 py-3">{fmt.dateTime(e.created_at)}</td>
                    <td className="px-4 py-3">{e.user ? `${e.user.first_name} ${e.user.last_name}` : "System"}</td>
                    <td className="px-4 py-3 font-mono text-xs">{e.action}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{describe(e) || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} /></div>
        </div>
      )}
    </div>
  );
}

export default function AuditPage() {
  return (
    <RequireCan action="audit.view" description="Only clinic admins can view the audit log.">
      <AuditScreen />
    </RequireCan>
  );
}
