// features/chart/case-view.tsx  (F16: one case as a single story)
"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, ClipboardList, Loader2, Plus, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { toothLabel } from "@/features/treatments/tooth";
import { getToothCase, updateToothCase } from "./api";
import { CaseStatusBadge, isCaseLocked } from "./case-status";
import { CONDITION_STYLES } from "./conditions";
import { FindingDialog } from "./finding-dialog";
import { useInvalidateChart } from "./hooks";
import type { ToothCaseDetail, ToothCaseStatus } from "@/types/api";

type TimelineItem = { key: string; at: string; icon: React.ReactNode; title: string; body?: string | null; meta?: string };

function buildTimeline(c: ToothCaseDetail, money: (v: string) => string): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const e of c.chart_entries) {
    items.push({
      key: `e-${e.id}`,
      at: e.recorded_at,
      icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
      title: `${CONDITION_STYLES[e.condition].label}${e.surface ? `, surface ${e.surface}` : ""}`,
      body: e.notes,
      meta: `Finding · ${e.recorded_by.first_name} ${e.recorded_by.last_name}`,
    });
  }
  for (const t of c.treatments) {
    items.push({
      key: `t-${t.id}`,
      at: t.performed_at ?? t.created_at,
      icon: <Stethoscope className="h-4 w-4" aria-hidden="true" />,
      title: `${t.catalog.name} (${toothLabel(t.tooth_number, t.surfaces)})`,
      body: t.notes,
      meta: `Treatment · ${t.status.replace("_", " ")} · ${money(t.net_price)}`,
    });
  }
  for (const i of c.images) {
    if (!i.taken_at) continue;
    items.push({
      key: `i-${i.id}`,
      at: i.taken_at,
      icon: <Camera className="h-4 w-4" aria-hidden="true" />,
      title: i.image_type.replace(/_/g, " "),
      body: i.notes,
      meta: "Image",
    });
  }
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

function ConfirmStatusDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  busy,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={busy} onClick={onConfirm}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditCard({ c, patientId, canEdit }: { c: ToothCaseDetail; patientId: string; canEdit: boolean }) {
  const invalidate = useInvalidateChart(patientId);
  const [title, setTitle] = useState(c.title);
  const [diag, setDiag] = useState(c.diagnosis_notes ?? "");
  const [plan, setPlan] = useState(c.treatment_plan ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const dirty = title.trim() !== c.title || diag.trim() !== (c.diagnosis_notes ?? "") || plan.trim() !== (c.treatment_plan ?? "");
  const save = useMutation({
    mutationFn: () =>
      updateToothCase(patientId, c.id, {
        ...(title.trim() !== c.title && { title: title.trim() }),
        ...(diag.trim() !== (c.diagnosis_notes ?? "") && { diagnosis_notes: diag.trim() || null }),
        ...(plan.trim() !== (c.treatment_plan ?? "") && { treatment_plan: plan.trim() || null }),
      }),
    onSuccess: () => {
      toast.success("Case saved");
      invalidate();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (Object.keys(err.fields).length) return setErrors(err.fields);
        return setBanner(err.message);
      }
      setBanner("Something went wrong. Please try again.");
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setBanner(null);
        if (!title.trim()) return setErrors({ title: "Enter a title" });
        setErrors({});
        save.mutate();
      }}
      className="rounded-xl border border-border bg-card p-5 shadow-sm"
    >
      <h2 className="mb-3 text-sm font-semibold">Details</h2>
      {!canEdit && isCaseLocked(c.status) && (
        <p className="mb-3 text-sm text-muted-foreground">This case is {c.status}. Reopen it to edit.</p>
      )}
      <fieldset disabled={!canEdit || save.isPending} className="space-y-4 border-0 p-0">
        <div className="space-y-1.5">
          <Label htmlFor="cv-title">Title</Label>
          <Input id="cv-title" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={!!errors.title} />
          <FieldError message={errors.title} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cv-diag">Diagnosis notes</Label>
          <Textarea id="cv-diag" rows={3} value={diag} onChange={(e) => setDiag(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cv-plan">Treatment plan</Label>
          <Textarea id="cv-plan" rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} />
        </div>
      </fieldset>
      {banner && <div className="mt-3"><FormBanner message={banner} /></div>}
      {canEdit && (
        <div className="mt-4 flex justify-end">
          <Button type="submit" disabled={!dirty || save.isPending}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}

export function CaseView({ patientId, caseId }: { patientId: string; caseId: string }) {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const invalidate = useInvalidateChart(patientId);
  const [findingOpen, setFindingOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | "close" | "reopen">(null);

  const q = useQuery({
    queryKey: queryKeys.toothCase(patientId, caseId),
    queryFn: () => getToothCase(patientId, caseId),
    retry: (n, err) => !(err instanceof ApiError && err.status === 404) && n < 2,
  });

  const setStatus = useMutation({
    mutationFn: (status: ToothCaseStatus) => updateToothCase(patientId, caseId, { status }),
    onSuccess: (_r, status) => {
      toast.success(status === "closed" ? "Case closed" : status === "open" ? "Case reopened" : "Case updated");
      invalidate();
      setConfirm(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not update the case");
      setConfirm(null);
    },
  });

  const back = (
    <Link href={`/patients/${patientId}?tab=chart`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Dental chart
    </Link>
  );

  if (q.isPending) return <div>{back}<Skeleton className="mb-4 h-10 w-72" /><Skeleton className="h-64 w-full" /></div>;
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404) {
      return <div>{back}<EmptyState icon={ClipboardList} title="Case not found" description="It may belong to another patient, or the link is wrong." /></div>;
    }
    return <div>{back}<ErrorState message={q.error.message} onRetry={() => q.refetch()} /></div>;
  }

  const c = q.data;
  const locked = isCaseLocked(c.status);
  const canCase = can(user, "cases.write");
  const canChart = can(user, "chart.write");
  const timeline = buildTimeline(c, fmt.money);

  return (
    <div>
      {back}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <CaseStatusBadge status={c.status} />
            Tooth {c.tooth_number} · started {fmt.date(c.created_at)} by {c.created_by.first_name} {c.created_by.last_name}
            {c.closed_at && ` · closed ${fmt.date(c.closed_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canChart && !locked && (
            <Button onClick={() => setFindingOpen(true)}><Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Add finding</Button>
          )}
          {canCase && c.status === "open" && (
            <Button variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate("in_progress")}>Start work</Button>
          )}
          {canCase && c.status === "in_progress" && (
            <Button variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate("resolved")}>Mark resolved</Button>
          )}
          {canCase && !locked && <Button variant="outline" onClick={() => setConfirm("close")}>Close case</Button>}
          {canCase && locked && <Button variant="outline" onClick={() => setConfirm("reopen")}>Reopen case</Button>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <EditCard key={`${c.updated_at}-${c.status}`} c={c} patientId={patientId} canEdit={canCase && !locked} />
        </div>
        <section className="rounded-xl border border-border bg-card p-5 shadow-sm lg:col-span-3" aria-label="Timeline">
          <h2 className="mb-4 text-sm font-semibold">Timeline</h2>
          {timeline.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nothing recorded for this case yet.</p>
          ) : (
            <ol className="relative space-y-5 border-l border-border pl-6">
              {timeline.map((t) => (
                <li key={t.key} className="relative">
                  <span className="absolute -left-[37px] flex h-7 w-7 items-center justify-center rounded-full border border-border bg-card text-[#0F766E]">{t.icon}</span>
                  <p className="text-sm font-medium">{t.title}</p>
                  <p className="text-xs text-muted-foreground">{fmt.date(t.at)}{t.meta ? ` · ${t.meta}` : ""}</p>
                  {t.body && <p className="mt-1 whitespace-pre-wrap text-sm">{t.body}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <FindingDialog open={findingOpen} onOpenChange={setFindingOpen} patientId={patientId} tooth={c.tooth_number} openCases={[c]} defaultCaseId={c.id} />
      <ConfirmStatusDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "reopen" ? "Reopen this case?" : "Close this case?"}
        description={
          confirm === "reopen"
            ? "The case becomes open again and can be edited."
            : "A closed case cannot be edited and no new findings can be added until it is reopened."
        }
        confirmLabel={confirm === "reopen" ? "Reopen case" : "Close case"}
        busy={setStatus.isPending}
        onConfirm={() => setStatus.mutate(confirm === "reopen" ? "open" : "closed")}
      />
    </div>
  );
}
