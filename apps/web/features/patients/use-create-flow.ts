// features/patients/use-create-flow.ts
// Creating a patient, including the "this patient may already exist" step (409 DUPLICATE_PATIENT).
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { createPatient } from "./api";
import type { CreatePatientInput, DuplicateMatch, Patient } from "@/types/api";

function extractMatches(err: ApiError): DuplicateMatch[] {
  const data = err.data as { matches?: DuplicateMatch[] } | undefined;
  return data?.matches ?? [];
}

export function useCreatePatientFlow(onCreated: (patient: Patient) => void) {
  const queryClient = useQueryClient();
  const [duplicates, setDuplicates] = useState<DuplicateMatch[] | null>(null);
  const [pending, setPending] = useState<CreatePatientInput | null>(null);

  const mutation = useMutation({
    mutationFn: createPatient,
    onSuccess: (patient) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
      setDuplicates(null);
      setPending(null);
      onCreated(patient);
    },
  });

  /** Throws on field or network errors (the form shows them). A duplicate opens the dialog instead. */
  async function submit(input: CreatePatientInput): Promise<void> {
    try {
      await mutation.mutateAsync(input);
    } catch (err) {
      if (err instanceof ApiError && err.code === "DUPLICATE_PATIENT") {
        setDuplicates(extractMatches(err));
        setPending(input);
        return;
      }
      throw err;
    }
  }

  /** Resend the same data with confirm_duplicate: true. */
  async function createAnyway(): Promise<void> {
    if (!pending) return;
    await mutation.mutateAsync({ ...pending, confirm_duplicate: true });
  }

  function dismissDuplicates() {
    setDuplicates(null);
    setPending(null);
  }

  return {
    submit,
    createAnyway,
    dismissDuplicates,
    duplicates,
    isCreating: mutation.isPending,
  };
}