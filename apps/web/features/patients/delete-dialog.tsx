// features/patients/delete-dialog.tsx
// Admin only. Deleting hides the patient (soft delete); history stays for the audit log.
"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { deletePatient } from "./api";

export function DeletePatientDialog({
  open,
  onOpenChange,
  patientId,
  name,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId: string;
  name: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const del = useMutation({
    mutationFn: () => deletePatient(patientId),
    onSuccess: () => {
      toast.success(`${name} was deleted`);
      queryClient.removeQueries({ queryKey: queryKeys.patient(patientId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      onOpenChange(false);
      router.replace("/patients");
    },
    onError: (err) =>
      toast.error(err instanceof ApiError ? err.message : "Could not delete the patient"),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !del.isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>
            The patient will disappear from lists and search. Their record is kept for the audit log.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={del.isPending} onClick={() => onOpenChange(false)}>
            Keep patient
          </Button>
          <Button variant="destructive" disabled={del.isPending} onClick={() => del.mutate()}>
            {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Delete patient
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
