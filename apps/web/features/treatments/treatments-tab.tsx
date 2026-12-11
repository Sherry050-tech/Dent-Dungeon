// features/treatments/treatments-tab.tsx
"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { deleteTreatment, listTreatments, updateTreatment } from "./api";
import { toothLabel } from "./tooth";
import { TreatmentDialog } from "./treatment-dialog";
import type { PatientTreatment, TreatmentStatus } from "@/types/api";

const STATUS: Record<TreatmentStatus, { label: string; cls: string }> = {
  planned: { label: "Planned", cls: "bg-[#E0F2FE] text-[#0369A1]" },
  in_progress: { label: "In progress", cls: "bg-[#FEF3C7] text-[#B45309]" },
  completed: { label: "Completed", cls: "bg-[#DCFCE7] text-[#15803D]" },
  cancelled: { label: "Cancelled", cls: "bg-[#F1F5F9] text-[#475569]" },
};

const NEXT: Record<TreatmentStatus, { label: string; to: TreatmentStatus }[]> = {
  planned: [{ label: "Start", to: "in_progress" }, { label: "Cancel", to: "cancelled" }],
  in_progress: [{ label: "Complete", to: "completed" }, { label: "Cancel", to: "cancelled" }],
  completed: [],
  cancelled: [],
};

export function TreatmentsTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const writable = can(user, "treatments.write");
  const fmt = useClinicFormat();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PatientTreatment | undefined>();

  const q = useQuery({ queryKey: queryKeys.treatments(patientId), queryFn: () => listTreatments(patientId) });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.treatments(patientId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.patient(patientId) });
  };
  const fail = (e: unknown) => toast.error(e instanceof ApiError ? e.message : "Something went wrong");

  const status = useMutation({
    mutationFn: ({ id, to }: { id: string; to: TreatmentStatus }) => updateTreatment(id, { status: to }),
    onSuccess: refresh,
    onError: fail,
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteTreatment(id),
    onSuccess: () => { toast.success("Treatment removed"); refresh(); },
    onError: fail,
  });

  if (q.isPending) return <Skeleton className="h-48 w-full" />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => q.refetch()} />;

  const items = q.data;
  const total = items.filter((t) => t.status !== "cancelled").reduce((s, t) => s + Number(t.net_price), 0);
  const busy = status.isPending || remove.isPending;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {items.length} treatment{items.length === 1 ? "" : "s"} · total <span className="font-semibold text-foreground tabular-nums">{fmt.money(total)}</span>
        </p>
        {writable && (
          <Button onClick={() => { setEditing(undefined); setDialogOpen(true); }}>
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Add treatment
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={Stethoscope}
          title="No treatments yet"
          description={writable ? "Plan the first treatment for this patient." : "Treatments added by the doctor will appear here."}
        />
      ) : (
        <ul className="space-y-2">
          {items.map((t) => {
            const locked = t.status === "completed" || t.status === "cancelled";
            return (
              <li key={t.id} className={cn("rounded-xl border border-border bg-card p-4 shadow-sm", t.status === "cancelled" && "opacity-70")}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">{t.catalog.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {toothLabel(t.tooth_number, t.surfaces)} · Dr {t.doctor.first_name} {t.doctor.last_name}
                      {t.performed_at ? ` · done ${fmt.date(t.performed_at)}` : ""}
                    </p>
                    {t.notes && <p className="mt-1 text-sm">{t.notes}</p>}
                  </div>
                  <div className="text-right">
                    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS[t.status].cls)}>{STATUS[t.status].label}</span>
                    <p className="mt-1 text-sm font-semibold tabular-nums">{fmt.money(t.net_price)}</p>
                    {Number(t.discount) > 0 && <p className="text-xs text-muted-foreground tabular-nums">{fmt.money(t.price)} − {fmt.money(t.discount)}</p>}
                  </div>
                </div>
                {writable && !locked && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {NEXT[t.status].map((n) => (
                      <Button key={n.to} size="sm" variant={n.to === "cancelled" ? "outline" : "default"} disabled={busy}
                        onClick={() => status.mutate({ id: t.id, to: n.to })}>{n.label}</Button>
                    ))}
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => { setEditing(t); setDialogOpen(true); }}>Edit</Button>
                    {t.status === "planned" && (
                      <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => remove.mutate(t.id)}>Remove</Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {writable && <TreatmentDialog open={dialogOpen} onOpenChange={setDialogOpen} patientId={patientId} treatment={editing} />}
    </div>
  );
}
