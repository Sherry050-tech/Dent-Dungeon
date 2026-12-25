// app/(app)/billing/page.tsx  (clinic-wide invoices; admin and receptionist)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Receipt, X } from "lucide-react";
import { RequireCan } from "@/components/auth/require-can";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PatientPicker, type PatientPick } from "@/components/ui/patient-picker";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { listInvoices } from "@/features/billing/api";
import { CreateInvoiceDialog } from "@/features/billing/create-invoice-dialog";
import { InvoiceTable } from "@/features/billing/invoice-table";
import { STATUS_OPTIONS } from "@/features/billing/utils";
import { queryKeys } from "@/lib/query-keys";
import type { InvoiceStatus } from "@/types/api";

const LIMIT = 20;
const ALL = "all";

function BillingScreen() {
  const [status, setStatus] = useState(ALL);
  const [patient, setPatient] = useState<PatientPick | null>(null);
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const filters = {
    status: status === ALL ? undefined : (status as InvoiceStatus),
    patient_id: patient?.id,
    page,
    limit: LIMIT,
  };
  const q = useQuery({ queryKey: queryKeys.invoices(filters), queryFn: () => listInvoices(filters) });
  const filtered = status !== ALL || !!patient;

  return (
    <div>
      <PageHeader
        title="Billing"
        subtitle="Invoices and payments for the whole clinic."
        actions={<Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" aria-hidden="true" /> New invoice</Button>}
      />

      <div className="mb-4 flex flex-wrap items-start gap-3">
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-48" aria-label="Filter by status"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All statuses</SelectItem>
            {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex min-w-64 flex-1 items-start gap-2 sm:max-w-sm">
          <div className="flex-1"><PatientPicker value={patient} onChange={(p) => { setPatient(p); setPage(1); }} /></div>
          {patient && (
            <Button variant="ghost" size="icon" aria-label="Clear patient filter" onClick={() => { setPatient(null); setPage(1); }}>
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>

      {q.isPending ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={filtered ? "No invoices match" : "No invoices yet"}
          description={filtered ? "Try a different status or patient." : "Create the first invoice from a patient's completed treatments."}
          action={!filtered ? <Button onClick={() => setCreateOpen(true)}>New invoice</Button> : undefined}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <InvoiceTable items={q.data.items} showPatient />
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} /></div>
        </div>
      )}

      <CreateInvoiceDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

export default function BillingPage() {
  return (
    <RequireCan action="billing.manage" description="Only admins and receptionists can see billing.">
      <BillingScreen />
    </RequireCan>
  );
}
