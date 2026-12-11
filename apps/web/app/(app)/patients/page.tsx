// app/(app)/patients/page.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { MoreHorizontal, Search, SearchX, UserPlus, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listPatients } from "@/features/patients/api";
import { PatientFormSheet } from "@/features/patients/patient-form-sheet";
import { QuickAddDialog } from "@/features/patients/quick-add-dialog";
import type { PatientFormValues } from "@/features/patients/schemas";
import { useClinicFormat } from "@/features/settings/hooks";
import { useDebounce } from "@/hooks/use-debounce";
import { ageLabel } from "@/lib/format";
import { queryKeys } from "@/lib/query-keys";
import type { PatientListItem } from "@/types/api";

const LIMIT = 20;

type SheetState = { patientId?: string; initial?: Partial<PatientFormValues> } | null;

function RowMenu({ patient, onEdit }: { patient: PatientListItem; onEdit: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Actions for ${patient.first_name} ${patient.last_name}`}
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/patients/${patient.id}`}>Open profile</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>Edit</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default function PatientsPage() {
  const [searchInput, setSearchInput] = useState("");
  const search = useDebounce(searchInput.trim(), 300);
  const [page, setPage] = useState(1);
  const [quickOpen, setQuickOpen] = useState(false);
  const [sheet, setSheet] = useState<SheetState>(null);
  const { date } = useClinicFormat();

  const filters = { search: search || undefined, page, limit: LIMIT };
  const query = useQuery({
    queryKey: queryKeys.patients(filters),
    queryFn: () => listPatients(filters),
    placeholderData: keepPreviousData, // no flicker while typing
  });

  const hasSearch = search !== "";
  const total = query.data?.total ?? 0;

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle="Search, register and open patient records."
        actions={
          <Button onClick={() => setQuickOpen(true)}>
            <UserPlus aria-hidden="true" />
            Add patient
          </Button>
        }
      />

      <div className="mb-4 flex items-center gap-3">
        <div className="relative max-w-md flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            autoFocus
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, phone or patient number"
            aria-label="Search patients"
            className="pl-9"
          />
        </div>
        {query.data && (
          <p className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
            {total} {total === 1 ? "patient" : "patients"}
          </p>
        )}
      </div>

      {query.isPending ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading patients">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[52px] w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : total === 0 ? (
        hasSearch ? (
          <EmptyState
            icon={SearchX}
            title={`No patients match '${search}'`}
            description="Check the spelling or add a new patient."
            action={<Button onClick={() => setQuickOpen(true)}>Add patient</Button>}
          />
        ) : (
          <EmptyState
            icon={Users}
            title="No patients yet"
            description="Add your first patient to get started."
            action={<Button onClick={() => setQuickOpen(true)}>Add patient</Button>}
          />
        )
      ) : (
        <>
          {/* Desktop and tablet: table */}
          <div className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-sm md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Patient</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Age</TableHead>
                  <TableHead>Last visit</TableHead>
                  <TableHead>Next appointment</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {query.data.items.map((p) => (
                  <TableRow key={p.id} className="h-[52px]">
                    <TableCell>
                      <Link
                        href={`/patients/${p.id}`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {p.first_name} {p.last_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">{p.patient_number}</p>
                    </TableCell>
                    <TableCell className="tabular-nums">{p.phone ?? "—"}</TableCell>
                    <TableCell className="tabular-nums">{ageLabel(p.date_of_birth)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.last_visit ? date(p.last_visit) : "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {p.next_appointment ? date(p.next_appointment) : "—"}
                    </TableCell>
                    <TableCell>
                      <RowMenu patient={p} onEdit={() => setSheet({ patientId: p.id })} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Phone: cards */}
          <ul className="space-y-2 md:hidden">
            {query.data.items.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 shadow-sm"
              >
                <Link href={`/patients/${p.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p.first_name} {p.last_name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.patient_number} · {ageLabel(p.date_of_birth)}
                  </p>
                  <p className="mt-1 text-sm tabular-nums text-muted-foreground">
                    {p.phone ?? "No phone"}
                  </p>
                  {p.next_appointment && (
                    <p className="mt-1 text-xs text-primary">
                      Next: {date(p.next_appointment)}
                    </p>
                  )}
                </Link>
                <RowMenu patient={p} onEdit={() => setSheet({ patientId: p.id })} />
              </li>
            ))}
          </ul>

          <Pagination page={page} limit={LIMIT} total={total} onPageChange={setPage} />
        </>
      )}

      <QuickAddDialog
        open={quickOpen}
        onOpenChange={setQuickOpen}
        onMoreDetails={(values) => {
          setQuickOpen(false);
          setSheet({ initial: values });
        }}
      />

      <PatientFormSheet
        open={sheet !== null}
        onOpenChange={(open) => !open && setSheet(null)}
        patientId={sheet?.patientId}
        initialValues={sheet?.initial}
      />
    </>
  );
}