// features/chart/tooth-panel.tsx
// The side panel for one tooth: current state per surface, Add finding, cases, and the tooth's history.
// The 3D jaw (F17) opens THIS SAME panel, so keep it free of anything 2D-specific.
"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { FolderPlus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { ToothImages } from "@/features/files/tooth-images";
import { listToothCases } from "./api";
import { CaseDialog } from "./case-dialog";
import { CaseStatusBadge, isCaseLocked } from "./case-status";
import { CONDITION_STYLES, surfaceStates } from "./conditions";
import { FindingDialog } from "./finding-dialog";
import { useToothHistory } from "./hooks";
import { ToothIcon } from "./tooth-icon";
import type { ToothCondition } from "@/types/api";

function ConditionChip({ c }: { c: ToothCondition }) {
  const s = CONDITION_STYLES[c];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-xs font-medium"
      style={{ borderStyle: s.dashed ? "dashed" : "solid" }}
    >
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border border-slate-400" style={{ background: s.color }} />
      {s.label}
    </span>
  );
}

export function ToothPanel({
  patientId,
  tooth,
  onClose,
}: {
  patientId: string;
  tooth: number | null;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const canChart = can(user, "chart.write");
  const canCase = can(user, "cases.write");
  const [findingOpen, setFindingOpen] = useState(false);
  const [surface, setSurface] = useState<string | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);

  const history = useToothHistory(patientId, tooth);
  const cases = useQuery({
    queryKey: queryKeys.toothCases(patientId, { tooth }),
    queryFn: () => listToothCases(patientId, { tooth_number: tooth ?? undefined }),
    enabled: tooth !== null,
  });

  const openCases = (cases.data ?? []).filter((c) => !isCaseLocked(c.status));
  const states = tooth && history.data ? surfaceStates(tooth, history.data) : null;
  const fills: Record<string, string> = {};
  if (states) for (const [s, c] of Object.entries(states.bySurface)) fills[s] = c ? CONDITION_STYLES[c].color : "#FFFFFF";

  function addFinding(s: string | null) {
    setSurface(s);
    setFindingOpen(true);
  }

  return (
    <>
      <Sheet open={tooth !== null} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full gap-0 overflow-y-auto p-0 sm:max-w-md">
          <SheetHeader>
            <SheetTitle>Tooth {tooth}</SheetTitle>
            <SheetDescription>Current condition by surface and the full history.</SheetDescription>
          </SheetHeader>

          {tooth !== null && (
            <div className="space-y-6 px-4 pb-6">
              <div className="flex items-center gap-4">
                <ToothIcon
                  tooth={tooth}
                  fills={fills}
                  className="h-24 w-24 shrink-0"
                  onSurfaceClick={canChart ? (s) => addFinding(s) : undefined}
                />
                <div className="min-w-0 space-y-1.5 text-sm">
                  {history.isPending ? (
                    <Skeleton className="h-10 w-40" />
                  ) : states && (states.whole || Object.values(states.bySurface).some(Boolean)) ? (
                    <>
                      {states.whole && (
                        <p className="flex flex-wrap items-center gap-2"><span className="text-muted-foreground">Whole tooth</span> <ConditionChip c={states.whole} /></p>
                      )}
                      {Object.entries(states.bySurface)
                        .filter(([, c]) => c && c !== states.whole)
                        .map(([s, c]) => (
                          <p key={s} className="flex flex-wrap items-center gap-2"><span className="font-semibold">{s}</span> <ConditionChip c={c!} /></p>
                        ))}
                    </>
                  ) : (
                    <p className="text-muted-foreground">No findings recorded yet.</p>
                  )}
                  {canChart && <p className="text-xs text-muted-foreground">Tap a surface on the tooth to add a finding for it.</p>}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {canChart && (
                  <Button onClick={() => addFinding(null)}>
                    <Plus className="mr-2 h-4 w-4" aria-hidden="true" /> Add finding
                  </Button>
                )}
                {canCase && openCases.length === 0 && (
                  <Button variant="outline" onClick={() => setCaseOpen(true)}>
                    <FolderPlus className="mr-2 h-4 w-4" aria-hidden="true" /> Start a case
                  </Button>
                )}
              </div>
              {!canChart && <p className="text-sm text-muted-foreground">You can view the chart. Only doctors and admins can add findings.</p>}

              <section aria-label="Cases for this tooth">
                <h3 className="mb-2 text-sm font-semibold">Cases</h3>
                {cases.isPending ? (
                  <Skeleton className="h-12 w-full" />
                ) : (cases.data ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No cases for this tooth.</p>
                ) : (
                  <ul className="space-y-2">
                    {cases.data!.map((c) => (
                      <li key={c.id}>
                        <Link href={`/patients/${patientId}/cases/${c.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm hover:bg-muted/50">
                          <span className="min-w-0 truncate font-medium">{c.title}</span>
                          <CaseStatusBadge status={c.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {canCase && openCases.length > 0 && (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => setCaseOpen(true)}>Start another case</Button>
                )}
              </section>

              <ToothImages patientId={patientId} tooth={tooth} />

              <section aria-label="History">
                <h3 className="mb-2 text-sm font-semibold">History</h3>
                {history.isPending ? (
                  <div className="space-y-2"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
                ) : history.isError ? (
                  <ErrorState message={history.error.message} onRetry={() => history.refetch()} />
                ) : history.data.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nothing recorded for this tooth.</p>
                ) : (
                  <ol className="space-y-2">
                    {history.data.map((h) => (
                      <li key={h.id} className="rounded-lg border border-border p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2">
                            <ConditionChip c={h.condition} />
                            <span className="text-muted-foreground">{h.surface ? `Surface ${h.surface}` : "Whole tooth"}</span>
                          </span>
                          <span className="text-xs text-muted-foreground">{fmt.date(h.recorded_at)}</span>
                        </div>
                        {h.notes && <p className="mt-1.5 whitespace-pre-wrap">{h.notes}</p>}
                        <p className="mt-1 text-xs text-muted-foreground">Recorded by {h.recorded_by.first_name} {h.recorded_by.last_name}</p>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <FindingDialog
        open={findingOpen}
        onOpenChange={setFindingOpen}
        patientId={patientId}
        tooth={tooth}
        initialSurface={surface}
        openCases={openCases}
        defaultCaseId={openCases.length === 1 ? openCases[0].id : undefined}
      />
      <CaseDialog open={caseOpen} onOpenChange={setCaseOpen} patientId={patientId} tooth={tooth} />
    </>
  );
}
