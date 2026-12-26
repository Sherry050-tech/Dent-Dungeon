// app/(app)/patients/[patientId]/page.tsx
"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarPlus, Pencil, Trash2, UserX } from "lucide-react";
import { useAuth } from "@/features/auth/auth-provider";
import { AllergyBanner } from "@/features/patients/allergy-banner";
import { PatientAppointmentsTab } from "@/features/patients/appointments-tab";
import { DeletePatientDialog } from "@/features/patients/delete-dialog";
import { OverviewTab } from "@/features/patients/overview-tab";
import { PatientFormSheet } from "@/features/patients/patient-form-sheet";
import { getPatientSummary } from "@/features/patients/api";
import { ChartTab } from "@/features/chart/chart-tab";
import { AiTab } from "@/features/ai/ai-tab";
import { BillingTab } from "@/features/billing/billing-tab";
import { DocumentsTab } from "@/features/files/documents-tab";
import { ImagesTab } from "@/features/files/images-tab";
import { TreatmentsTab } from "@/features/treatments/treatments-tab";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { ageLabel } from "@/lib/format";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "chart", label: "Dental chart" },
  { key: "appointments", label: "Appointments" },
  { key: "treatments", label: "Treatments" },
  { key: "images", label: "Images" },
  { key: "documents", label: "Documents" },
  { key: "billing", label: "Billing" },
  { key: "ai", label: "AI assistant" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function ProfileScreen() {
  const { patientId } = useParams<{ patientId: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const { user } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Doctors cannot see invoices (admin and receptionist only), so they get no Billing tab.
  const tabs = TABS.filter(
    (t) => (t.key !== "billing" || can(user, "billing.manage")) && (t.key !== "ai" || can(user, "ai.use"))
  );
  const tabParam = search.get("tab");
  const tab: TabKey = tabs.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "overview";

  const q = useQuery({
    queryKey: queryKeys.patientSummary(patientId),
    queryFn: () => getPatientSummary(patientId),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  });

  if (q.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-10 w-full max-w-md" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404) {
      return (
        <EmptyState
          icon={UserX}
          title="Patient not found"
          description="They may have been deleted, or the link is wrong."
          action={<Button onClick={() => router.push("/patients")}>Back to patients</Button>}
        />
      );
    }
    return <ErrorState message={q.error.message} onRetry={() => q.refetch()} />;
  }

  const p = q.data.patient;
  const name = `${p.first_name} ${p.last_name}`;

  return (
    <div>
      <Link href="/patients" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Patients
      </Link>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] sm:leading-9">{name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {p.patient_number} · {ageLabel(p.date_of_birth)}
            {p.phone ? ` · ${p.phone}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild>
            <Link href={`/appointments?patient=${p.id}`}>
              <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" /> Book appointment
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil className="mr-2 h-4 w-4" aria-hidden="true" /> Edit
          </Button>
          {can(user, "patients.delete") && (
            <Button variant="outline" className="text-destructive" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Delete
            </Button>
          )}
        </div>
      </div>

      <AllergyBanner allergies={p.allergies} />

      <div role="tablist" aria-label="Patient sections" className="mb-5 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <Link
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            href={t.key === "overview" ? `/patients/${p.id}` : `/patients/${p.id}?tab=${t.key}`}
            replace
            scroll={false}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium",
              tab === t.key
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "overview" && <OverviewTab summary={q.data} />}
      {tab === "chart" && <ChartTab patientId={p.id} initialTooth={Number(search.get("tooth")) || null} />}
      {tab === "appointments" && (
        <PatientAppointmentsTab patientId={p.id} onBook={() => router.push(`/appointments?patient=${p.id}`)} />
      )}
      {tab === "treatments" && <TreatmentsTab patientId={p.id} />}
      {tab === "images" && <ImagesTab patientId={p.id} />}
      {tab === "documents" && <DocumentsTab patientId={p.id} />}
      {tab === "ai" && <AiTab patientId={p.id} />}
      {tab === "billing" && <BillingTab patient={{ id: p.id, first_name: p.first_name, last_name: p.last_name, patient_number: p.patient_number }} />}

      <PatientFormSheet open={editOpen} onOpenChange={setEditOpen} patientId={p.id} />
      <DeletePatientDialog open={deleteOpen} onOpenChange={setDeleteOpen} patientId={p.id} name={name} />
    </div>
  );
}

export default function PatientProfilePage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <ProfileScreen />
    </Suspense>
  );
}
