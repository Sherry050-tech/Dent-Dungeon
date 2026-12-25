// features/chart/finding-dialog.tsx  (add a chart finding: surface, condition, notes, optional case)
"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { allowedSurfaces } from "@/features/treatments/tooth";
import { addChartEntry } from "./api";
import { CONDITION_ORDER, CONDITION_STYLES } from "./conditions";
import { useInvalidateChart } from "./hooks";
import type { ToothCase, ToothCondition } from "@/types/api";

const SURFACE_NAMES: Record<string, string> = {
  M: "Mesial", O: "Occlusal", D: "Distal", B: "Buccal", L: "Lingual", I: "Incisal",
};
const NO_CASE = "none";

function Form({
  patientId,
  tooth,
  initialSurface,
  openCases,
  defaultCaseId,
  onClose,
}: {
  patientId: string;
  tooth: number;
  initialSurface: string | null;
  openCases: ToothCase[];
  defaultCaseId?: string;
  onClose: () => void;
}) {
  const invalidate = useInvalidateChart(patientId);
  const [surface, setSurface] = useState<string | null>(initialSurface);
  const [condition, setCondition] = useState<ToothCondition | "">("");
  const [notes, setNotes] = useState("");
  const [caseId, setCaseId] = useState(defaultCaseId ?? NO_CASE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      addChartEntry(patientId, {
        tooth_number: tooth,
        surface,
        condition: condition as ToothCondition,
        notes: notes.trim() || null,
        tooth_case_id: caseId === NO_CASE ? null : caseId,
      }),
    onSuccess: () => {
      toast.success("Finding added");
      invalidate();
      onClose();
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
    if (!condition) return setErrors({ condition: "Choose a condition" });
    setErrors({});
    save.mutate();
  }

  const chip = (value: string | null, label: string, title?: string) => (
    <button
      key={label}
      type="button"
      aria-pressed={surface === value}
      title={title}
      onClick={() => setSurface(value)}
      className={cn(
        "h-8 min-w-8 rounded-md border px-2.5 text-xs font-semibold",
        surface === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:bg-muted"
      )}
    >
      {label}
      {title && <span className="sr-only"> {title}</span>}
    </button>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}

      <div className="space-y-1.5">
        <Label>Surface</Label>
        <div role="group" aria-label="Surface" className="flex flex-wrap gap-2">
          {chip(null, "Whole tooth")}
          {allowedSurfaces(tooth).map((s) => chip(s, s, SURFACE_NAMES[s]))}
        </div>
        <FieldError message={errors.surface} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="f-cond">Condition</Label>
        <Select value={condition} onValueChange={(v) => setCondition(v as ToothCondition)}>
          <SelectTrigger id="f-cond" className="w-full" aria-invalid={!!errors.condition}>
            <SelectValue placeholder="Choose a condition" />
          </SelectTrigger>
          <SelectContent>
            {CONDITION_ORDER.map((c) => (
              <SelectItem key={c} value={c}>
                {CONDITION_STYLES[c].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError message={errors.condition} />
      </div>

      {openCases.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="f-case">Add to a case (optional)</Label>
          <Select value={caseId} onValueChange={setCaseId}>
            <SelectTrigger id="f-case" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_CASE}>No case, quick finding</SelectItem>
              {openCases.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <FieldError message={errors.tooth_case_id} />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="f-notes">Notes</Label>
        <Textarea id="f-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <FieldError message={errors.notes} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Add finding
        </Button>
      </DialogFooter>
    </form>
  );
}

export function FindingDialog({
  open,
  onOpenChange,
  patientId,
  tooth,
  initialSurface = null,
  openCases = [],
  defaultCaseId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  tooth: number | null;
  initialSurface?: string | null;
  openCases?: ToothCase[];
  defaultCaseId?: string;
}) {
  return (
    <Dialog open={open && tooth !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add finding{tooth ? `, tooth ${tooth}` : ""}</DialogTitle>
          <DialogDescription>Each finding is added to the tooth&apos;s history. Earlier entries are never changed.</DialogDescription>
        </DialogHeader>
        {open && tooth !== null && (
          <Form
            key={`${tooth}-${initialSurface}`}
            patientId={patientId}
            tooth={tooth}
            initialSurface={initialSurface}
            openCases={openCases}
            defaultCaseId={defaultCaseId}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
