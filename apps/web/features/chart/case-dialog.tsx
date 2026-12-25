// features/chart/case-dialog.tsx  (F16: start a case for a tooth)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createToothCase } from "./api";
import { useInvalidateChart } from "./hooks";

function Form({ patientId, tooth, onClose }: { patientId: string; tooth: number; onClose: () => void }) {
  const router = useRouter();
  const invalidate = useInvalidateChart(patientId);
  const [title, setTitle] = useState(`Tooth ${tooth} `);
  const [diagnosis, setDiagnosis] = useState("");
  const [plan, setPlan] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () =>
      createToothCase(patientId, {
        tooth_number: tooth,
        title: title.trim(),
        diagnosis_notes: diagnosis.trim() || null,
        treatment_plan: plan.trim() || null,
      }),
    onSuccess: (c) => {
      toast.success("Case started");
      invalidate();
      onClose();
      router.push(`/patients/${patientId}/cases/${c.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (Object.keys(err.fields).length) return setErrors(err.fields);
        return setBanner(err.status === 0 || err.status < 500 ? err.message : "Something went wrong. Please try again.");
      }
      setBanner("Something went wrong. Please try again.");
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    if (!title.trim()) return setErrors({ title: "Enter a title" });
    if (title.length > 180) return setErrors({ title: "Title must be 180 characters or fewer" });
    setErrors({});
    create.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      <div className="space-y-1.5">
        <Label htmlFor="c-title">Title</Label>
        <Input id="c-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} placeholder="Tooth 36 root canal" />
        <FieldError message={errors.title} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="c-diag">Diagnosis notes</Label>
        <Textarea id="c-diag" rows={3} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
        <FieldError message={errors.diagnosis_notes} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="c-plan">Treatment plan</Label>
        <Textarea id="c-plan" rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} />
        <FieldError message={errors.treatment_plan} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>Cancel</Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Start case
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CaseDialog({
  open,
  onOpenChange,
  patientId,
  tooth,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  tooth: number | null;
}) {
  return (
    <Dialog open={open && tooth !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Start a case{tooth ? `, tooth ${tooth}` : ""}</DialogTitle>
          <DialogDescription>A case groups the findings, treatments and images of one tooth problem across visits.</DialogDescription>
        </DialogHeader>
        {open && tooth !== null && <Form key={tooth} patientId={patientId} tooth={tooth} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
