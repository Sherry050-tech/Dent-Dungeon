// features/patients/appointments-tab.tsx
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarX } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { listPatientAppointments } from "@/features/appointments/api";
import { useClinicFormat } from "@/features/settings/hooks";
import { queryKeys } from "@/lib/query-keys";

const LIMIT = 10;

export function PatientAppointmentsTab({ patientId, onBook }: { patientId: string; onBook: () => void }) {
  const [page, setPage] = useState(1);
  const fmt = useClinicFormat();
  const q = useQuery({
    queryKey: queryKeys.appointments({ patientId, page }),
    queryFn: () => listPatientAppointments(patientId, page, LIMIT),
  });

  if (q.isPending) return <Skeleton className="h-48 w-full" />;
  if (q.isError) return <ErrorState message={q.error.message} onRetry={() => q.refetch()} />;
  if (q.data.items.length === 0) {
    return (
      <EmptyState
        icon={CalendarX}
        title="No appointments yet"
        description="Book the first visit for this patient."
        action={<button className="text-sm font-medium text-primary hover:underline" onClick={onBook}>Book appointment</button>}
      />
    );
  }
  return (
    <div className="rounded-xl border border-border bg-card shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Doctor</th>
              <th className="px-4 py-3 font-medium">Reason</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {q.data.items.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap px-4 py-3">{fmt.dateTime(a.start_time)}</td>
                <td className="px-4 py-3">Dr {a.doctor.first_name} {a.doctor.last_name}</td>
                <td className="px-4 py-3 text-muted-foreground">{a.reason ?? "—"}</td>
                <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 pb-4">
        <Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} />
      </div>
    </div>
  );
}
