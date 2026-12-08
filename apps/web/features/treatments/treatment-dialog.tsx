// features/treatments/treatment-dialog.tsx  (add or edit a patient treatment)
"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-provider";
import { listCatalog } from "@/features/catalog/api";
import { useClinicFormat } from "@/features/settings/hooks";
import { listDoctors } from "@/features/users/api";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { createTreatment, updateTreatment } from "./api";
import { ToothPicker } from "./tooth-picker";
import type { PatientTreatment } from "@/types/api";

const MONEY = /^\d+(\.\d{1,2})?$/;

function Form({ patientId, treatment, onClose }: { patientId: string; treatment?: PatientTreatment; onClose: () => void }) {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const queryClient = useQueryClient();

  const catalogQ = useQuery({
    queryKey: queryKeys.catalog({ is_active: true, limit: 100, scope: "picker" }),
    queryFn: () => listCatalog({ is_active: true, limit: 100 }),
  });
  const doctorsQ = useQuery({ queryKey: queryKeys.doctors, queryFn: listDoctors });
  const catalog = catalogQ.data?.items ?? [];
  const doctors = doctorsQ.data?.items ?? [];

  const [catalogId, setCatalogId] = useState(treatment?.catalog.id ?? "");
  const [doctorId, setDoctorId] = useState(treatment?.doctor.id ?? "");
  const [tooth, setTooth] = useState<number | null>(treatment?.tooth_number ?? null);
  const [surfaces, setSurfaces] = useState(treatment?.surfaces ?? "");
  const [price, setPrice] = useState(treatment?.price ?? "");
  const [priceTouched, setPriceTouched] = useState(!!treatment);
  const [discount, setDiscount] = useState(treatment?.discount ?? "0");
  const [notes, setNotes] = useState(treatment?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const did = doctorId || (user && doctors.some((d) => d.id === user.id) ? user.id : doctors.length === 1 ? doctors[0].id : "");

  const save = useMutation({
    mutationFn: () => {
      const body = {
        doctor_id: did,
        tooth_number: tooth,
        surfaces: surfaces || null,
        price: Number(price).toFixed(2),
        discount: Number(discount || 0).toFixed(2),
        notes: notes.trim() || null,
      };
      return treatment
        ? updateTreatment(treatment.id, body)
        : createTreatment(patientId, { ...body, catalog_id: catalogId });
    },
    onSuccess: () => {
      toast.success(treatment ? "Treatment updated" : "Treatment added");
      void queryClient.invalidateQueries({ queryKey: queryKeys.treatments(patientId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patient(patientId) });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.fields && Object.keys(err.fields).length) setErrors(err.fields as Record<string, string>);
        else setBanner(err.message);
      } else setBanner("Something went wrong");
    },
  });

  function chooseCatalog(id: string) {
    setCatalogId(id);
    const item = catalog.find((c) => c.id === id);
    if (item && !priceTouched) setPrice(item.default_price);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!treatment && !catalogId) next.catalog_id = "Choose a treatment";
    if (!did) next.doctor_id = "Choose the treating doctor";
    if (!MONEY.test(price.trim())) next.price = "Enter a price like 1500";
    if (discount && !MONEY.test(discount.trim())) next.discount = "Enter a valid discount";
    else if (MONEY.test(price.trim()) && Number(discount || 0) > Number(price)) next.discount = "Discount cannot be more than the price";
    setErrors(next);
    setBanner(null);
    if (Object.keys(next).length) return;
    save.mutate();
  }

  const e = (k: string) => (errors[k] ? <p role="alert" className="mt-1 text-xs text-destructive">{errors[k]}</p> : null);
  const net = MONEY.test(price.trim()) ? Number(price) - Number(discount || 0) : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{banner}</p>}

      <div>
        <Label>Treatment</Label>
        {treatment ? (
          <p className="mt-1.5 text-sm font-medium">{treatment.catalog.name}</p>
        ) : (
          <>
            <Select value={catalogId} onValueChange={chooseCatalog}>
              <SelectTrigger className="mt-1.5 w-full" aria-invalid={!!errors.catalog_id}>
                <SelectValue placeholder={catalogQ.isPending ? "Loading..." : "Choose from the price list"} />
              </SelectTrigger>
              <SelectContent>
                {catalog.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name} · {fmt.money(c.default_price)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {e("catalog_id")}
            {catalogQ.isSuccess && catalog.length === 0 && (
              <p className="mt-1 text-xs text-muted-foreground">The price list is empty. An admin can add the starter pack under Treatment price list.</p>
            )}
          </>
        )}
      </div>

      <div>
        <Label>Doctor</Label>
        <Select value={did} onValueChange={setDoctorId}>
          <SelectTrigger className="mt-1.5 w-full" aria-invalid={!!errors.doctor_id}><SelectValue placeholder="Choose doctor" /></SelectTrigger>
          <SelectContent>
            {doctors.map((d) => <SelectItem key={d.id} value={d.id}>Dr {d.first_name} {d.last_name}</SelectItem>)}
          </SelectContent>
        </Select>
        {e("doctor_id")}
      </div>

      <div>
        <Label>Tooth (optional)</Label>
        <div className="mt-1.5">
          <ToothPicker tooth={tooth} surfaces={surfaces} onChange={(t, s) => { setTooth(t); setSurfaces(s); }} />
        </div>
        {e("tooth_number")}{e("surfaces")}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="t-price">Price</Label>
          <Input id="t-price" inputMode="decimal" value={price} className="mt-1.5" aria-invalid={!!errors.price}
            onChange={(ev) => { setPrice(ev.target.value); setPriceTouched(true); }} />
          {e("price")}
        </div>
        <div>
          <Label htmlFor="t-disc">Discount</Label>
          <Input id="t-disc" inputMode="decimal" value={discount} className="mt-1.5" aria-invalid={!!errors.discount}
            onChange={(ev) => setDiscount(ev.target.value)} />
          {e("discount")}
        </div>
      </div>
      {net !== null && net >= 0 && <p className="text-sm text-muted-foreground">Patient pays <span className="font-semibold text-foreground tabular-nums">{fmt.money(net)}</span></p>}

      <div>
        <Label htmlFor="t-notes">Notes</Label>
        <Textarea id="t-notes" rows={2} value={notes} onChange={(ev) => setNotes(ev.target.value)} className="mt-1.5" />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {treatment ? "Save changes" : "Add treatment"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TreatmentDialog({
  open,
  onOpenChange,
  patientId,
  treatment,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  treatment?: PatientTreatment;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{treatment ? "Edit treatment" : "Add treatment"}</DialogTitle>
          <DialogDescription>Planned treatments can be changed until they are completed.</DialogDescription>
        </DialogHeader>
        {open && <Form key={treatment?.id ?? "new"} patientId={patientId} treatment={treatment} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
