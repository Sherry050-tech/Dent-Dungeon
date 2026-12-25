// features/billing/billing-tab.tsx  (the "Billing" tab on a patient)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Receipt } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/lib/query-keys";
import { listInvoices } from "./api";
import { CreateInvoiceDialog } from "./create-invoice-dialog";
import { InvoiceTable } from "./invoice-table";
import type { PatientPick } from "@/components/ui/patient-picker";

const LIMIT = 10;

export function BillingTab({ patient }: { patient: PatientPick }) {
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const filters = { patient_id: patient.id, page, limit: LIMIT };
  const q = useQuery({ queryKey: queryKeys.invoices(filters), queryFn: () => listInvoices(filters) });

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Create invoice</Button>
      </div>
      {q.isPending ? (
        <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices yet"
          description="Turn this patient's completed treatments into an invoice."
          action={<Button onClick={() => setCreateOpen(true)}>Create invoice</Button>}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <InvoiceTable items={q.data.items} showPatient={false} />
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} /></div>
        </div>
      )}
      <CreateInvoiceDialog open={createOpen} onOpenChange={setCreateOpen} patient={patient} />
    </div>
  );
}
