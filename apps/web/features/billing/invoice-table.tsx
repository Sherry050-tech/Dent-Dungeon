// features/billing/invoice-table.tsx  (shared by the patient Billing tab and the clinic Billing page)
"use client";

import Link from "next/link";
import { useClinicFormat } from "@/features/settings/hooks";
import { formatDateOnly } from "@/lib/format";
import { InvoiceStatusBadge, fromCents, balanceOf } from "./utils";
import type { InvoiceListItem } from "@/types/api";

export function InvoiceTable({ items, showPatient }: { items: InvoiceListItem[]; showPatient: boolean }) {
  const fmt = useClinicFormat();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="border-b border-border text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Invoice</th>
            {showPatient && <th className="px-4 py-3 font-medium">Patient</th>}
            <th className="hidden px-4 py-3 font-medium sm:table-cell">Date</th>
            <th className="px-4 py-3 text-right font-medium">Total</th>
            <th className="hidden px-4 py-3 text-right font-medium md:table-cell">Balance</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {items.map((i) => (
            <tr key={i.id} className="hover:bg-muted/40">
              <td className="px-4 py-3">
                <Link href={`/billing/${i.id}`} className="font-medium text-primary hover:underline">{i.invoice_number}</Link>
                {i.due_date && <span className="block text-xs text-muted-foreground">Due {formatDateOnly(i.due_date)}</span>}
              </td>
              {showPatient && (
                <td className="px-4 py-3">
                  <Link href={`/patients/${i.patient.id}?tab=billing`} className="hover:underline">
                    {i.patient.first_name} {i.patient.last_name}
                  </Link>
                </td>
              )}
              <td className="hidden px-4 py-3 sm:table-cell">{fmt.date(i.issued_at ?? i.created_at)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{fmt.money(i.total)}</td>
              <td className="hidden px-4 py-3 text-right tabular-nums md:table-cell">
                {i.status === "void" || i.status === "draft" ? "—" : fmt.money(fromCents(balanceOf(i)))}
              </td>
              <td className="px-4 py-3"><InvoiceStatusBadge status={i.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
