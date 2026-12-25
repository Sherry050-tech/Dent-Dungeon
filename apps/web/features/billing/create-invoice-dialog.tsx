// features/billing/create-invoice-dialog.tsx
// Pick completed, unbilled treatments and/or add custom lines. Totals update as you type.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PatientPicker, type PatientPick } from "@/components/ui/patient-picker";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useClinicFormat } from "@/features/settings/hooks";
import { toothLabel } from "@/features/treatments/tooth";
import { createInvoice, listUnbilledTreatments } from "./api";
import { MONEY_RE, billingErrorMessage, fromCents, toCents } from "./utils";

interface Line { description: string; quantity: string; unit_price: string }
const emptyLine = (): Line => ({ description: "", quantity: "1", unit_price: "" });

function Form({ fixedPatient, onClose }: { fixedPatient?: PatientPick; onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const fmt = useClinicFormat();
  const [patient, setPatient] = useState<PatientPick | null>(fixedPatient ?? null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState("0");
  const [due, setDue] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const unbilled = useQuery({
    queryKey: queryKeys.unbilled(patient?.id ?? ""),
    queryFn: () => listUnbilledTreatments(patient!.id),
    enabled: !!patient,
  });
  const treatments = unbilled.data ?? [];

  const treatmentTotal = treatments.filter((t) => picked.has(t.id)).reduce((s, t) => s + toCents(t.net_price), 0);
  const lineTotal = lines.reduce((s, l) => {
    const q = Number(l.quantity);
    return s + (MONEY_RE.test(l.unit_price) && Number.isInteger(q) && q > 0 ? toCents(l.unit_price) * q : 0);
  }, 0);
  const subtotal = treatmentTotal + lineTotal;
  const disc = MONEY_RE.test(discount || "0") ? toCents(discount || "0") : 0;
  const total = subtotal - disc;

  const create = useMutation({
    mutationFn: () =>
      createInvoice({
        patient_id: patient!.id,
        treatment_ids: [...picked],
        custom_items: lines.map((l) => ({ description: l.description.trim(), quantity: Number(l.quantity), unit_price: fromCents(toCents(l.unit_price)) })),
        discount: fromCents(disc),
        due_date: due || null,
        notes: notes.trim() || null,
      }),
    onSuccess: (inv) => {
      toast.success(`${inv.invoice_number} created as a draft`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.invoicesAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.unbilled(inv.patient.id) });
      onClose();
      router.push(`/billing/${inv.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fields).length) return setErrors(err.fields);
      setBanner(billingErrorMessage(err));
    },
  });

  function toggle(id: string) {
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const next: Record<string, string> = {};
    if (!patient) next.patient = "Choose a patient";
    if (picked.size === 0 && lines.length === 0) next.items = "Add at least one treatment or custom line";
    lines.forEach((l, i) => {
      const q = Number(l.quantity);
      if (!l.description.trim()) next[`line-${i}`] = "Enter a description";
      else if (!Number.isInteger(q) || q < 1) next[`line-${i}`] = "Quantity must be a whole number, 1 or more";
      else if (!MONEY_RE.test(l.unit_price)) next[`line-${i}`] = "Enter a price like 1500";
    });
    if (discount && !MONEY_RE.test(discount)) next.discount = "Enter a valid discount";
    else if (disc > subtotal) next.discount = "Discount cannot be more than the subtotal";
    setErrors(next);
    if (Object.keys(next).length) return;
    create.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {banner && <FormBanner message={banner} />}

      {!fixedPatient && (
        <div className="space-y-1.5">
          <Label>Patient</Label>
          <PatientPicker value={patient} onChange={(p) => { setPatient(p); setPicked(new Set()); }} invalid={!!errors.patient} />
          <FieldError message={errors.patient} />
        </div>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Completed treatments not yet billed</legend>
        {!patient ? (
          <p className="text-sm text-muted-foreground">Choose a patient to see their treatments.</p>
        ) : unbilled.isPending ? (
          <Skeleton className="h-16 w-full" />
        ) : unbilled.isError ? (
          <p role="alert" className="text-sm text-destructive">{unbilled.error.message}</p>
        ) : treatments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No completed, unbilled treatments. You can still add custom lines below.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {treatments.map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm">
                  <input type="checkbox" className="h-4 w-4" checked={picked.has(t.id)} onChange={() => toggle(t.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.catalog.name}</span>
                    <span className="block text-xs text-muted-foreground">{toothLabel(t.tooth_number, t.surfaces)}</span>
                  </span>
                  <span className="tabular-nums">{fmt.money(t.net_price)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <FieldError message={errors.treatment_ids} />
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Custom lines</legend>
        {lines.map((l, i) => (
          <div key={i} className="rounded-lg border border-border p-3">
            <div className="grid grid-cols-[1fr_4.5rem_6.5rem_auto] items-start gap-2">
              <Input aria-label={`Line ${i + 1} description`} placeholder="Description" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} />
              <Input aria-label={`Line ${i + 1} quantity`} inputMode="numeric" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value })} />
              <Input aria-label={`Line ${i + 1} unit price`} placeholder="Price" inputMode="decimal" value={l.unit_price} onChange={(e) => setLine(i, { unit_price: e.target.value })} />
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((ls) => ls.filter((_, k) => k !== i))}>
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <FieldError message={errors[`line-${i}`]} />
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Add custom line
        </Button>
        <FieldError message={errors.items ?? errors.custom_items} />
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="inv-discount">Discount</Label>
          <Input id="inv-discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} aria-invalid={!!errors.discount} />
          <FieldError message={errors.discount} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inv-due">Due date (optional)</Label>
          <Input id="inv-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="inv-notes">Notes</Label>
        <Textarea id="inv-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <dl className="space-y-1 rounded-lg bg-muted/50 p-3 text-sm" aria-live="polite">
        <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{fmt.money(fromCents(subtotal))}</dd></div>
        <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd className="tabular-nums">− {fmt.money(fromCents(disc))}</dd></div>
        <div className="flex justify-between border-t border-border pt-1 font-semibold"><dt>Total</dt><dd className="tabular-nums">{fmt.money(fromCents(Math.max(total, 0)))}</dd></div>
      </dl>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Create draft
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateInvoiceDialog({
  open,
  onOpenChange,
  patient,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  patient?: PatientPick;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Create invoice</DialogTitle>
          <DialogDescription>It starts as a draft. You can check it, then issue it.</DialogDescription>
        </DialogHeader>
        {open && <Form fixedPatient={patient} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
