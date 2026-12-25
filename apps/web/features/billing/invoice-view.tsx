// features/billing/invoice-view.tsx  (invoice detail: items, totals, payments, actions)
"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Receipt } from "lucide-react";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { formatDateOnly } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { getInvoice } from "./api";
import { EditDraftDialog, IssueDialog, PaymentDialog, VoidDialog } from "./invoice-dialogs";
import { InvoiceStatusBadge, balanceOf, fromCents, methodLabel } from "./utils";

export function InvoiceView({ invoiceId }: { invoiceId: string }) {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const [dlg, setDlg] = useState<null | "issue" | "pay" | "void" | "edit">(null);

  const q = useQuery({
    queryKey: queryKeys.invoice(invoiceId),
    queryFn: () => getInvoice(invoiceId),
    retry: (n, err) => !(err instanceof ApiError && (err.status === 404 || err.status === 403)) && n < 2,
  });

  const back = (
    <Link href="/billing" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Billing
    </Link>
  );

  if (q.isPending) return <div>{back}<Skeleton className="mb-4 h-10 w-64" /><Skeleton className="h-72 w-full" /></div>;
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404) {
      return <div>{back}<EmptyState icon={Receipt} title="Invoice not found" description="It may belong to another clinic, or the link is wrong." /></div>;
    }
    if (q.error instanceof ApiError && q.error.status === 403) {
      return <div>{back}<EmptyState icon={Receipt} title="You do not have access" description="Only admins and receptionists can see invoices." /></div>;
    }
    return <div>{back}<ErrorState message={q.error.message} onRetry={() => q.refetch()} /></div>;
  }

  const inv = q.data;
  const balance = balanceOf(inv);
  const manage = can(user, "billing.manage");
  const payable = inv.status === "issued" || inv.status === "partially_paid";

  return (
    <div>
      {back}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight">
            {inv.invoice_number} <InvoiceStatusBadge status={inv.status} />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <Link href={`/patients/${inv.patient.id}?tab=billing`} className="font-medium text-foreground hover:underline">
              {inv.patient.first_name} {inv.patient.last_name}
            </Link>
            {inv.patient.patient_number ? ` · ${inv.patient.patient_number}` : ""}
            {" · "}created {fmt.date(inv.created_at)}
            {inv.issued_at && ` · issued ${fmt.date(inv.issued_at)}`}
            {inv.due_date && ` · due ${formatDateOnly(inv.due_date)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {manage && inv.status === "draft" && (
            <>
              <Button variant="outline" onClick={() => setDlg("edit")}><Pencil className="mr-2 h-4 w-4" aria-hidden="true" /> Edit</Button>
              <Button onClick={() => setDlg("issue")}>Issue invoice</Button>
            </>
          )}
          {manage && payable && <Button onClick={() => setDlg("pay")}>Record payment</Button>}
          {can(user, "billing.void") && inv.status !== "void" && (
            <Button variant="outline" className="text-destructive" onClick={() => setDlg("void")}>Void</Button>
          )}
        </div>
      </div>

      {inv.status === "void" && (
        <p role="status" className="mb-4 rounded-lg border border-[#BE123C]/30 bg-[#FFE4E6] px-4 py-3 text-sm text-[#9F1239]">
          This invoice is void{inv.void_reason ? `: ${inv.void_reason}` : "."}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card shadow-sm lg:col-span-2" aria-label="Items">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-4 py-3 text-right font-medium">Qty</th>
                  <th className="hidden px-4 py-3 text-right font-medium sm:table-cell">Price</th>
                  <th className="px-4 py-3 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {inv.items.map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-3">{i.description}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{i.quantity}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums sm:table-cell">{fmt.money(i.unit_price)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt.money(i.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {inv.notes && <p className="border-t border-border px-4 py-3 text-sm"><span className="text-muted-foreground">Notes: </span>{inv.notes}</p>}
        </section>

        <aside className="space-y-5">
          <dl className="space-y-2 rounded-xl border border-border bg-card p-5 text-sm shadow-sm" aria-label="Totals">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{fmt.money(inv.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd className="tabular-nums">− {fmt.money(inv.discount)}</dd></div>
            <div className="flex justify-between border-t border-border pt-2 font-semibold"><dt>Total</dt><dd className="tabular-nums">{fmt.money(inv.total)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Paid</dt><dd className="tabular-nums">{fmt.money(inv.paid_amount)}</dd></div>
            <div className="flex justify-between text-base font-semibold">
              <dt>Balance</dt>
              <dd className="tabular-nums">{inv.status === "void" ? "—" : fmt.money(fromCents(balance))}</dd>
            </div>
          </dl>

          <section className="rounded-xl border border-border bg-card p-5 shadow-sm" aria-label="Payments">
            <h2 className="mb-3 text-sm font-semibold">Payments</h2>
            {inv.payments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {inv.payments.map((p) => (
                  <li key={p.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{methodLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}</p>
                      <p className="text-xs text-muted-foreground">
                        {fmt.dateTime(p.paid_at)}{p.received_by ? ` · ${p.received_by.first_name} ${p.received_by.last_name}` : ""}
                      </p>
                    </div>
                    <span className="tabular-nums">{fmt.money(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>

      <IssueDialog invoice={inv} open={dlg === "issue"} onOpenChange={(o) => !o && setDlg(null)} />
      <PaymentDialog invoice={inv} open={dlg === "pay"} onOpenChange={(o) => !o && setDlg(null)} />
      <VoidDialog invoice={inv} open={dlg === "void"} onOpenChange={(o) => !o && setDlg(null)} />
      <EditDraftDialog invoice={inv} open={dlg === "edit"} onOpenChange={(o) => !o && setDlg(null)} />
    </div>
  );
}
