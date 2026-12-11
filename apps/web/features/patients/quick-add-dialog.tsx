// features/patients/quick-add-dialog.tsx  (updated: optional onCreated, used by the booking dialog)
// Fast registration: first name, last name, phone, date of birth. Target: under 60 seconds.
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { applyServerErrors } from "@/lib/form-errors";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { DuplicateDialog } from "./duplicate-dialog";
import { quickAddSchema, toCreateInput, type QuickAddValues } from "./schemas";
import { useCreatePatientFlow } from "./use-create-flow";
import type { Patient } from "@/types/api";

const FIELDS = ["first_name", "last_name", "phone", "date_of_birth"] as const;

function QuickAddForm({
  onClose,
  onMoreDetails,
  onCreated,
}: {
  onClose: () => void;
  onMoreDetails?: (values: QuickAddValues) => void;
  onCreated?: (patient: Patient) => void;
}) {
  const router = useRouter();
  const [banner, setBanner] = useState<string | null>(null);

  const flow = useCreatePatientFlow((patient) => {
    toast.success("Patient added");
    onClose();
    if (onCreated) onCreated(patient);
    else router.push(`/patients/${patient.id}`);
  });

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<QuickAddValues>({
    resolver: zodResolver(quickAddSchema),
    defaultValues: { first_name: "", last_name: "", phone: "", date_of_birth: "" },
  });

  async function onSubmit(values: QuickAddValues) {
    setBanner(null);
    try {
      await flow.submit(toCreateInput(values));
    } catch (err) {
      setBanner(applyServerErrors(err, setError, FIELDS));
    }
  }

  async function onCreateAnyway() {
    try {
      await flow.createAnyway();
    } catch (err) {
      flow.dismissDuplicates();
      setBanner(applyServerErrors(err, setError, FIELDS));
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {banner && <FormBanner message={banner} />}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="qa_first_name">First name</Label>
            <Input
              id="qa_first_name"
              autoFocus
              autoComplete="off"
              aria-invalid={!!errors.first_name}
              {...register("first_name")}
            />
            <FieldError message={errors.first_name?.message} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa_last_name">Last name</Label>
            <Input
              id="qa_last_name"
              autoComplete="off"
              aria-invalid={!!errors.last_name}
              {...register("last_name")}
            />
            <FieldError message={errors.last_name?.message} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="qa_phone">Phone</Label>
          <Input
            id="qa_phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder="0300 1234567"
            aria-invalid={!!errors.phone}
            {...register("phone")}
          />
          <FieldError message={errors.phone?.message} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="qa_dob">Date of birth</Label>
          <Input
            id="qa_dob"
            type="date"
            min="1900-01-01"
            max={today}
            aria-invalid={!!errors.date_of_birth}
            {...register("date_of_birth")}
          />
          <FieldError message={errors.date_of_birth?.message} />
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-between">
          {onMoreDetails ? (
            <Button
              type="button"
              variant="ghost"
              onClick={() => onMoreDetails(getValues())}
              disabled={isSubmitting}
            >
              Add more details
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
              Add patient
            </Button>
          </div>
        </DialogFooter>
      </form>

      <DuplicateDialog
        matches={flow.duplicates}
        busy={flow.isCreating}
        onCreateAnyway={onCreateAnyway}
        onClose={flow.dismissDuplicates}
        onOpenExisting={() => {
          flow.dismissDuplicates();
          onClose();
        }}
      />
    </>
  );
}

export function QuickAddDialog({
  open,
  onOpenChange,
  onMoreDetails,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMoreDetails?: (values: QuickAddValues) => void;
  onCreated?: (patient: Patient) => void; // when given, the dialog does not navigate to the profile
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add patient</DialogTitle>
          <DialogDescription>
            Just the basics. You can add medical details any time.
          </DialogDescription>
        </DialogHeader>
        {/* Rendered only while open, so the form starts empty every time */}
        {open && (
          <QuickAddForm
            onClose={() => onOpenChange(false)}
            onMoreDetails={onMoreDetails}
            onCreated={onCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}