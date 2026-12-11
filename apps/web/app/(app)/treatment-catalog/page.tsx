// app/(app)/treatment-catalog/page.tsx  (price list; edit = admin only)
"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ListChecks, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAuth } from "@/features/auth/auth-provider";
import { addStarterPack, listCatalog, updateCatalogItem } from "@/features/catalog/api";
import { CatalogFormDialog } from "@/features/catalog/catalog-form";
import { useClinicFormat } from "@/features/settings/hooks";
import { useDebounce } from "@/hooks/use-debounce";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import type { CatalogItem } from "@/types/api";

const LIMIT = 20;

export default function TreatmentCatalogPage() {
  const { user } = useAuth();
  const canEdit = can(user, "catalog.edit");
  const fmt = useClinicFormat();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 300);
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | undefined>();

  const filters = { search: search || undefined, page, limit: LIMIT };
  const q = useQuery({ queryKey: queryKeys.catalog(filters), queryFn: () => listCatalog(filters) });

  const starter = useMutation({
    mutationFn: addStarterPack,
    onSuccess: (r) => {
      toast.success(`${r.created} added, ${r.skipped} already in your list`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.catalogAll });
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not add the starter pack"),
  });

  const toggle = useMutation({
    mutationFn: (i: CatalogItem) => updateCatalogItem(i.id, { is_active: !i.is_active }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.catalogAll }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not update"),
  });

  const openAdd = () => { setEditing(undefined); setFormOpen(true); };
  const total = q.data?.total ?? 0;

  return (
    <div>
      <PageHeader
        title="Treatment price list"
        subtitle="The treatments your clinic offers and their default prices."
        actions={
          canEdit ? (
            <>
              <Button variant="outline" disabled={starter.isPending} onClick={() => starter.mutate()}>
                {starter.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />}
                Add starter pack
              </Button>
              <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Add treatment</Button>
            </>
          ) : undefined
        }
      />

      <Input
        value={text}
        onChange={(e) => { setText(e.target.value); setPage(1); }}
        placeholder="Search by name or code"
        aria-label="Search treatments"
        className="mb-4 max-w-sm"
      />

      {q.isPending ? (
        <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        search ? (
          <EmptyState icon={ListChecks} title="No treatments match" description={`Nothing matches "${search}".`} />
        ) : (
          <EmptyState
            icon={ListChecks}
            title="Your price list is empty"
            description={canEdit ? "Add the common dental treatments in one click, then adjust the prices." : "Ask a clinic admin to set up the price list."}
            action={canEdit ? <Button onClick={() => starter.mutate()} disabled={starter.isPending}>Add starter pack</Button> : undefined}
          />
        )
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Treatment</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Category</th>
                  <th className="px-4 py-3 text-right font-medium">Price</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Status</th>
                  {canEdit && <th className="px-4 py-3"><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.items.map((i) => (
                  <tr key={i.id} className={i.is_active ? "" : "opacity-60"}>
                    <td className="px-4 py-3 font-mono text-xs">{i.code}</td>
                    <td className="px-4 py-3 font-medium">{i.name}</td>
                    <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{i.category ?? "—"}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt.money(i.default_price)}</td>
                    <td className="hidden px-4 py-3 md:table-cell"><StatusBadge status={i.is_active ? "active" : "inactive"} /></td>
                    {canEdit && (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => { setEditing(i); setFormOpen(true); }}>Edit</Button>
                        <Button variant="ghost" size="sm" disabled={toggle.isPending} onClick={() => toggle.mutate(i)}>
                          {i.is_active ? "Deactivate" : "Activate"}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} /></div>
        </div>
      )}

      {canEdit && <CatalogFormDialog open={formOpen} onOpenChange={setFormOpen} item={editing} />}
    </div>
  );
}
