// features/patients/overview-tab.tsx
"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { useClinicFormat } from "@/features/settings/hooks";
import { ageLabel, formatDateOnly } from "@/lib/format";
import { toothLabel } from "@/features/treatments/tooth";
import type { PatientSummary } from "@/types/api";

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm">{value?.trim() ? value : "—"}</dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function OverviewTab({ summary }: { summary: PatientSummary }) {
  const { patient: p, upcoming_appointments, active_treatments } = summary;
  const fmt = useClinicFormat();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Personal details">
        <dl className="grid grid-cols-2 gap-4">
          <Field label="Date of birth" value={p.date_of_birth ? `${formatDateOnly(p.date_of_birth)} (${ageLabel(p.date_of_birth)})` : null} />
          <Field label="Gender" value={p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : null} />
          <Field label="Phone" value={p.phone} />
          <Field label="Patient number" value={p.patient_number} />
          <Field label="Emergency contact" value={p.emergency_contact_name} />
          <Field label="Emergency phone" value={p.emergency_contact_phone} />
        </dl>
      </Card>

      <Card title="Medical">
        <dl className="space-y-4">
          <Field label="Allergies" value={p.allergies} />
          <Field label="Medical history" value={p.medical_history} />
          <Field label="Medications" value={p.medications} />
          <Field label="Notes" value={p.notes} />
        </dl>
      </Card>

      <Card title="Upcoming appointments">
        {upcoming_appointments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No upcoming appointments.</p>
        ) : (
          <ul className="divide-y divide-border">
            {upcoming_appointments.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{fmt.dateTime(a.start_time)}</p>
                  <p className="truncate text-muted-foreground">
                    Dr {a.doctor.first_name} {a.doctor.last_name}
                    {a.reason ? ` · ${a.reason}` : ""}
                  </p>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Active treatments">
        {active_treatments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active treatments.</p>
        ) : (
          <ul className="divide-y divide-border">
            {active_treatments.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{t.catalog.name}</p>
                  <p className="text-muted-foreground">Tooth {toothLabel(t.tooth_number, t.surfaces)}</p>
                </div>
                <span className="tabular-nums">{fmt.money(t.net_price)}</span>
              </li>
            ))}
          </ul>
        )}
        <Link href="?tab=treatments" className="mt-3 inline-block text-sm text-primary hover:underline">
          See all treatments
        </Link>
      </Card>
    </div>
  );
}
