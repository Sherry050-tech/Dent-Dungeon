// app/(app)/billing/[invoiceId]/page.tsx
"use client";

import { useParams } from "next/navigation";
import { InvoiceView } from "@/features/billing/invoice-view";

export default function InvoicePage() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  return <InvoiceView invoiceId={invoiceId} />;
}
