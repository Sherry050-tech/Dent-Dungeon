// features/billing/utils.tsx
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import type { InvoiceStatus, PaymentMethod } from "@/types/api";

export const toCents = (v: string | number | null | undefined) => Math.round(Number(v ?? 0) * 100);
export const fromCents = (c: number) => (c / 100).toFixed(2);
export const balanceOf = (inv: { total: string; paid_amount: string }) => toCents(inv.total) - toCents(inv.paid_amount);
export const MONEY_RE = /^\d+(\.\d{1,2})?$/;

export const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "mobile_wallet", label: "Mobile wallet" },
  { value: "other", label: "Other" },
];
export const methodLabel = (m: PaymentMethod) => METHODS.find((x) => x.value === m)?.label ?? m;

export const STATUS_OPTIONS: { value: InvoiceStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "issued", label: "Issued" },
  { value: "partially_paid", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "void", label: "Void" },
];

const STATUS_STYLES: Record<InvoiceStatus, string> = {
  draft: "bg-[#F1F5F9] text-[#475569]",
  issued: "bg-[#E0F2FE] text-[#0369A1]",
  partially_paid: "bg-[#FEF3C7] text-[#B45309]",
  paid: "bg-[#DCFCE7] text-[#15803D]",
  void: "bg-[#FFE4E6] text-[#BE123C]",
};

export function InvoiceStatusBadge({ status, className }: { status: InvoiceStatus; className?: string }) {
  const label = STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status;
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLES[status], className)}>
      {label}
    </span>
  );
}

// F20 step 5: the three billing error codes become clear sentences, not a generic failure.
export function billingErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case "OVERPAYMENT":
        return "That payment is more than the amount still owed. Enter the balance or less.";
      case "INVOICE_NOT_PAYABLE":
        return "This invoice cannot take a payment. It must be issued first, and a void invoice is closed.";
      case "INVOICE_LOCKED":
        return "This invoice can no longer be edited because it has been issued.";
    }
    if (err.status === 0 || err.status >= 500) return "Something went wrong. Please try again.";
    return err.message;
  }
  return "Something went wrong. Please try again.";
}
