// features/billing/invoice-dialogs.tsx  (record payment, void, edit draft, issue confirmation)
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { queryKeys } from "@/lib/query-keys";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useClinicFormat } from "@/features/settings/hooks";
import { issueInvoice, recordPayment, updateInvoice, voidInvoice } from "./api";
import { METHODS, MONEY_RE, balanceOf, billingErrorMessage, fromCents, toCents } from "./utils";
import type { Invoice, PaymentMethod } from "@/types/api";

function useRefresh(invoice: Invoice) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: queryKeys.invoice(invoice.id) });
    void qc.invalidateQueries({ queryKey: queryKeys.invoicesAll });
    void qc.invalidateQueries({ queryKey: queryKeys.dashboard }); // revenue and outstanding balance change
    void qc.invalidateQueries({ queryKey: queryKeys.unbilled(invoice.patient.id) });
  };
}

type DialogProps = { invoice: Invoice; open: boolean; onOpenChange: (o: boolean) => void };

// ---------- record payment ----------
function PaymentForm({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const fmt = useClinicFormat();
  const refresh = useRefresh(invoice);
  const balance = balanceOf(invoice);
  const [amount, setAmount] = useState(fromCents(balance));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const pay = useMutation({
    mutationFn: () => recordPayment(invoice.id, { amount: fromCents(toCents(amount)), method, reference: reference.trim() || null }),
    onSuccess: () => {
      toast.success("Payment recorded");
      refresh();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code !== "OVERPAYMENT" && Object.keys(err.fields).length) return setErrors(err.fields);
      setBanner(billingErrorMessage(err));
      if (err instanceof ApiError && err.code === "OVERPAYMENT") setErrors({ amount: "More than the balance" });
      refresh(); // the balance may have changed under us (someone else just paid)
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const next: Record<string, string> = {};
    if (!MONEY_RE.test(amount) || toCents(amount) <= 0) next.amount = "Enter an amount above zero";
    else if (toCents(amount) > balance) next.amount = `Cannot be more than the balance (${fmt.money(fromCents(balance))})`;
    setErrors(next);
    if (Object.keys(next).length) return;
    pay.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      <p className="text-sm text-muted-foreground">Balance due: <span className="font-semibold text-foreground tabular-nums">{fmt.money(fromCents(balance))}</span></p>
      <div className="space-y-1.5">
        <Label htmlFor="p-amount">Amount</Label>
        <div className="flex gap-2">
          <Input id="p-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!errors.amount} />
          <Button type="button" variant="outline" onClick={() => setAmount(fromCents(balance))}>Full balance</Button>
        </div>
        <FieldError message={errors.amount} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-method">Method</Label>
        <Select value={method} onValueChange={(v) => setMethod(v as PaymentMethod)}>
          <SelectTrigger id="p-method" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
        </Select>
        <FieldError message={errors.method} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-ref">Reference (optional)</Label>
        <Input id="p-ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Receipt or transaction number" />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={pay.isPending}>Cancel</Button>
        <Button type="submit" disabled={pay.isPending}>
          {pay.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Record payment
        </Button>
      </DialogFooter>
    </form>
  );
}

export function PaymentDialog({ invoice, open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Record payment</DialogTitle>
          <DialogDescription>{invoice.invoice_number}</DialogDescription>
        </DialogHeader>
        {open && <PaymentForm invoice={invoice} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

// ---------- void ----------
function VoidForm({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const refresh = useRefresh(invoice);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const v = useMutation({
    mutationFn: () => voidInvoice(invoice.id, reason.trim()),
    onSuccess: () => {
      toast.success("Invoice voided");
      refresh();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fields.reason) return setError(err.fields.reason);
      setBanner(billingErrorMessage(err));
    },
  });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        if (!reason.trim()) return setError("Enter a reason");
        setError(null);
        v.mutate();
      }}
      className="space-y-4"
    >
      {banner && <FormBanner message={banner} />}
      <div className="space-y-1.5">
        <Label htmlFor="v-reason">Reason</Label>
        <Textarea id="v-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!error} />
        <FieldError message={error ?? undefined} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={v.isPending}>Keep invoice</Button>
        <Button type="submit" variant="destructive" disabled={v.isPending}>
          {v.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Void invoice
        </Button>
      </DialogFooter>
    </form>
  );
}

export function VoidDialog({ invoice, open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Void {invoice.invoice_number}?</DialogTitle>
          <DialogDescription>
            A void invoice no longer counts towards what the patient owes, and its treatments can be billed again. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {open && <VoidForm invoice={invoice} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

// ---------- edit draft ----------
function EditForm({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const refresh = useRefresh(invoice);
  const [discount, setDiscount] = useState(invoice.discount);
  const [due, setDue] = useState(invoice.due_date ?? "");
  const [notes, setNotes] = useState(invoice.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => updateInvoice(invoice.id, { discount: fromCents(toCents(discount || "0")), due_date: due || null, notes: notes.trim() || null }),
    onSuccess: () => {
      toast.success("Draft updated");
      refresh();
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fields).length) return setErrors(err.fields);
      setBanner(billingErrorMessage(err));
    },
  });
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        const next: Record<string, string> = {};
        if (!MONEY_RE.test(discount || "0")) next.discount = "Enter a valid discount";
        else if (toCents(discount || "0") > toCents(invoice.subtotal)) next.discount = "Discount cannot be more than the subtotal";
        setErrors(next);
        if (Object.keys(next).length) return;
        save.mutate();
      }}
      className="space-y-4"
    >
      {banner && <FormBanner message={banner} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="e-discount">Discount</Label>
          <Input id="e-discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-invalid={!!errors.discount} />
          <FieldError message={errors.discount} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="e-due">Due date</Label>
          <Input id="e-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="e-notes">Notes</Label>
        <Textarea id="e-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Save changes
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditDraftDialog({ invoice, open, onOpenChange }: DialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit draft</DialogTitle>
          <DialogDescription>{invoice.invoice_number} can be changed until it is issued.</DialogDescription>
        </DialogHeader>
        {open && <EditForm invoice={invoice} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

// ---------- issue ----------
export function IssueDialog({ invoice, open, onOpenChange }: DialogProps) {
  const refresh = useRefresh(invoice);
  const [banner, setBanner] = useState<string | null>(null);
  const issue = useMutation({
    mutationFn: () => issueInvoice(invoice.id),
    onSuccess: () => {
      toast.success(`${invoice.invoice_number} issued`);
      refresh();
      onOpenChange(false);
    },
    onError: (err) => setBanner(billingErrorMessage(err)),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!issue.isPending) { setBanner(null); onOpenChange(o); } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Issue {invoice.invoice_number}?</DialogTitle>
          <DialogDescription>Once issued, the invoice can take payments and its items can no longer be edited.</DialogDescription>
        </DialogHeader>
        {banner && <FormBanner message={banner} />}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={issue.isPending}>Not yet</Button>
          <Button onClick={() => issue.mutate()} disabled={issue.isPending}>
            {issue.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Issue invoice
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
