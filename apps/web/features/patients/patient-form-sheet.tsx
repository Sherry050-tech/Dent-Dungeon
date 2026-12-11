// features/patients/patient-form-sheet.tsx
// Full patient form in a side sheet. Used for "Add more details" (create) and "Edit" (edit).
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { applyServerErrors } from "@/lib/form-errors";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ErrorState } from "@/components/ui/error-state";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { DuplicateDialog } from "./duplicate-dialog";
import { getPatient, updatePatient } from "./api";
import {
  EMPTY_PATIENT_FORM,
  PATIENT_FIELD_NAMES,
  patientFormSchema,
  toCreateInput,
  toFormValues,
  toUpdateInput,
  type PatientFormValues,
} from "./schemas";
import { useCreatePatientFlow } from "./use-create-flow";
import type { Patient } from "@/types/api";

function Counter({ value }: { value: string }) {
  return (
    <p className="text-right text-xs text-muted-foreground tabular-nums">
      {value.length}/5000
    </p>
  );
}

function PatientForm({
  patient,
  initialValues,
  onDone,
  onCancel,
}: {
  patient?: Patient;
  initialValues?: Partial<PatientFormValues>;
  onDone: (saved: Patient, created: boolean) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<string | null>(null);

  const flow = useCreatePatientFlow((created) => {
    toast.success("Patient added");
    onDone(created, true);
  });

  const {
    register,
    control,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<PatientFormValues>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: patient
      ? toFormValues(patient)
      : { ...EMPTY_PATIENT_FORM, ...initialValues },
  });

  async function onSubmit(values: PatientFormValues) {
    setBanner(null);
    try {
      if (patient) {
        const saved = await updatePatient(patient.id, toUpdateInput(values));
        await queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
        await queryClient.invalidateQueries({ queryKey: queryKeys.patient(patient.id) });
        toast.success("Patient updated");
        onDone(saved, false);
      } else {
        await flow.submit(toCreateInput(values));
      }
    } catch (err) {
      setBanner(applyServerErrors(err, setError, PATIENT_FIELD_NAMES));
    }
  }

  async function onCreateAnyway() {
    try {
      await flow.createAnyway();
    } catch (err) {
      flow.dismissDuplicates();
      setBanner(applyServerErrors(err, setError, PATIENT_FIELD_NAMES));
    }
  }

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          {banner && <FormBanner message={banner} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="first_name">First name</Label>
              <Input
                id="first_name"
                autoFocus={!patient}
                aria-invalid={!!errors.first_name}
                {...register("first_name")}
              />
              <FieldError message={errors.first_name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="last_name">Last name</Label>
              <Input
                id="last_name"
                aria-invalid={!!errors.last_name}
                {...register("last_name")}
              />
              <FieldError message={errors.last_name?.message} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="gender">Gender</Label>
              <Controller
                name="gender"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value === "" ? "unspecified" : field.value}
                    onValueChange={(v) => field.onChange(v === "unspecified" ? "" : v)}
                  >
                    <SelectTrigger id="gender" className="w-full">
                      <SelectValue placeholder="Not specified" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unspecified">Not specified</SelectItem>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                      <SelectItem value="other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date_of_birth">Date of birth</Label>
              <Input
                id="date_of_birth"
                type="date"
                min="1900-01-01"
                max={today}
                aria-invalid={!!errors.date_of_birth}
                {...register("date_of_birth")}
              />
              <FieldError message={errors.date_of_birth?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input
              id="phone"
              type="tel"
              inputMode="tel"
              placeholder="0300 1234567"
              aria-invalid={!!errors.phone}
              {...register("phone")}
            />
            <FieldError message={errors.phone?.message} />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emergency_contact_name">Emergency contact</Label>
              <Input
                id="emergency_contact_name"
                aria-invalid={!!errors.emergency_contact_name}
                {...register("emergency_contact_name")}
              />
              <FieldError message={errors.emergency_contact_name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="emergency_contact_phone">Emergency phone</Label>
              <Input
                id="emergency_contact_phone"
                type="tel"
                inputMode="tel"
                aria-invalid={!!errors.emergency_contact_phone}
                {...register("emergency_contact_phone")}
              />
              <FieldError message={errors.emergency_contact_phone?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="allergies">Allergies</Label>
            <Textarea
              id="allergies"
              rows={2}
              placeholder="For example: penicillin, latex"
              aria-invalid={!!errors.allergies}
              {...register("allergies")}
            />
            <div className="flex justify-between gap-2">
              <FieldError message={errors.allergies?.message} />
              <Counter value={watch("allergies")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="medications">Current medications</Label>
            <Textarea
              id="medications"
              rows={2}
              aria-invalid={!!errors.medications}
              {...register("medications")}
            />
            <div className="flex justify-between gap-2">
              <FieldError message={errors.medications?.message} />
              <Counter value={watch("medications")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="medical_history">Medical history</Label>
            <Textarea
              id="medical_history"
              rows={3}
              aria-invalid={!!errors.medical_history}
              {...register("medical_history")}
            />
            <div className="flex justify-between gap-2">
              <FieldError message={errors.medical_history?.message} />
              <Counter value={watch("medical_history")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              rows={3}
              aria-invalid={!!errors.notes}
              {...register("notes")}
            />
            <div className="flex justify-between gap-2">
              <FieldError message={errors.notes?.message} />
              <Counter value={watch("notes")} />
            </div>
          </div>
        </div>

        <SheetFooter className="border-t border-border sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
            {patient ? "Save changes" : "Add patient"}
          </Button>
        </SheetFooter>
      </form>

      <DuplicateDialog
        matches={flow.duplicates}
        busy={flow.isCreating}
        onCreateAnyway={onCreateAnyway}
        onClose={flow.dismissDuplicates}
        onOpenExisting={() => {
          flow.dismissDuplicates();
          onCancel();
        }}
      />
    </>
  );
}

function EditLoader({
  patientId,
  onDone,
  onCancel,
}: {
  patientId: string;
  onDone: (saved: Patient, created: boolean) => void;
  onCancel: () => void;
}) {
  const query = useQuery({
    queryKey: queryKeys.patient(patientId),
    queryFn: () => getPatient(patientId),
  });

  if (query.isPending) {
    return (
      <div className="space-y-4 px-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="px-4">
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      </div>
    );
  }
  return <PatientForm patient={query.data} onDone={onDone} onCancel={onCancel} />;
}

export function PatientFormSheet({
  open,
  onOpenChange,
  patientId,
  initialValues,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  patientId?: string; // present = edit mode
  initialValues?: Partial<PatientFormValues>; // create mode: carry over what was typed in quick add
}) {
  const router = useRouter();

  function handleDone(saved: Patient, created: boolean) {
    onOpenChange(false);
    if (created) router.push(`/patients/${saved.id}`);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{patientId ? "Edit patient" : "Add patient"}</SheetTitle>
          <SheetDescription>
            {patientId
              ? "Update this patient's details."
              : "Add contact and medical details for the patient."}
          </SheetDescription>
        </SheetHeader>
        {/* Rendered only while open, so the form is fresh every time */}
        {open &&
          (patientId ? (
            <EditLoader
              patientId={patientId}
              onDone={handleDone}
              onCancel={() => onOpenChange(false)}
            />
          ) : (
            <PatientForm
              initialValues={initialValues}
              onDone={handleDone}
              onCancel={() => onOpenChange(false)}
            />
          ))}
      </SheetContent>
    </Sheet>
  );
}