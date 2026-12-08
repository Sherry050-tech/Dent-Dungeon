// components/ui/patient-picker.tsx
// Async patient search used by the booking dialog. Type to search, click to choose,
// or add a new patient on the spot.
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { QuickAddDialog } from "@/features/patients/quick-add-dialog";
import { listPatients } from "@/features/patients/api";
import { useDebounce } from "@/hooks/use-debounce";
import { queryKeys } from "@/lib/query-keys";

export interface PatientPick {
  id: string;
  first_name: string;
  last_name: string;
  patient_number: string;
}

export function PatientPicker({
  value,
  onChange,
  disabled,
  invalid,
}: {
  value: PatientPick | null;
  onChange: (patient: PatientPick | null) => void;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const [text, setText] = useState("");
  const search = useDebounce(text.trim(), 250);
  const [addOpen, setAddOpen] = useState(false);

  const filters = { search: search || undefined, page: 1, limit: 6 };
  const query = useQuery({
    queryKey: queryKeys.patients({ ...filters, scope: "picker" } as never),
    queryFn: () => listPatients(filters),
    enabled: !value && search.length > 0,
  });

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <p className="min-w-0 truncate text-sm font-medium">
          {value.first_name} {value.last_name}{" "}
          <span className="font-normal text-muted-foreground">{value.patient_number}</span>
        </p>
        {!disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Choose a different patient"
            onClick={() => onChange(null)}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Search by name, phone or patient number"
        aria-label="Search for a patient"
        aria-invalid={invalid}
        autoComplete="off"
        disabled={disabled}
      />

      {search.length > 0 && (
        <div className="rounded-lg border border-border bg-card">
          {query.isPending ? (
            <div className="space-y-1 p-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : query.isError ? (
            <p className="p-3 text-sm text-destructive">{query.error.message}</p>
          ) : query.data.items.length === 0 ? (
            <p className="p-3 text-sm text-muted-foreground">
              No patients match &lsquo;{search}&rsquo;.
            </p>
          ) : (
            <ul role="listbox" aria-label="Matching patients" className="max-h-48 overflow-y-auto">
              {query.data.items.map((p) => (
                <li key={p.id} role="option" aria-selected="false">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                    onClick={() => {
                      onChange({
                        id: p.id,
                        first_name: p.first_name,
                        last_name: p.last_name,
                        patient_number: p.patient_number,
                      });
                      setText("");
                    }}
                  >
                    <span className="font-medium">
                      {p.first_name} {p.last_name}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {p.patient_number}
                      {p.phone ? ` · ${p.phone}` : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {!disabled && (
        <Button type="button" variant="outline" size="sm" onClick={() => setAddOpen(true)}>
          <UserPlus aria-hidden="true" />
          New patient
        </Button>
      )}

      <QuickAddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        onCreated={(p) =>
          onChange({
            id: p.id,
            first_name: p.first_name,
            last_name: p.last_name,
            patient_number: p.patient_number,
          })
        }
      />
    </div>
  );
}