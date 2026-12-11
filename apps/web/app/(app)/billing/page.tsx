// app/(app)/billing/page.tsx  (placeholder: built in a later phase)
import { Receipt } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function BillingPage() {
  return (
    <div>
      <PageHeader title="Billing" subtitle="Invoices and payments." />
      <EmptyState
        icon={Receipt}
        title="Billing will appear here"
        description="This section is built in a later phase. Treatments you record now will feed into it."
      />
    </div>
  );
}
