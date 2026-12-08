// features/appointments/details-sheet.tsx
"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { canEditAppointment } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { cancelAppointment } from "./api";
import {
  STATUS_ACTIONS,
  canCancel,
  canReschedule,
  invalidateAppointments,
  useChangeStatus,
} from "./utils";
import type { Appointment } from "@/types/api";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

function Body({
  appointment,
  onClose,
  onReschedule,
}: {
  appointment: Appointment;
  onClose: () => void;
  onReschedule: (a: Appointment) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { date, time } = useClinicFormat();
  const change = useChangeStatus();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");

  const cancel = useMutation({
    mutationFn: () => cancelAppointment(appointment.id, reason),
    onSuccess: () => {
      invalidateAppointments(queryClient);
      toast.success("Appointment cancelled");
      onClose();
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not cancel"),
  });

  const editable = canEditAppointment(user, appointment);
  const actions = editable ? STATUS_ACTIONS[appointment.status] : [];

  return (
    <div className="space-y-5 overflow-y-auto px-4 pb-6">
      <div className="flex items-center justify-between">
        <StatusBadge status={appointment.status} />
        <Button asChild variant="link" size="sm">
          <Link href={`/patients/${appointment.patient.id}`}>Open profile</Link>
        </Button>
      </div>

      <dl className="space-y-3">
        <Row label="Patient">
          {appointment.patient.first_name} {appointment.patient.last_name}{" "}
          <span className="text-muted-foreground">{appointment.patient.patient_number}</span>
          {appointment.patient.phone && (
            <span className="block text-muted-foreground tabular-nums">{appointment.patient.phone}</span>
          )}
        </Row>
        <Row label="Dentist">
          Dr {appointment.doctor.first_name} {appointment.doctor.last_name}
        </Row>
        <Row label="When">
          {date(appointment.start_time)}, {time(appointment.start_time)} – {time(appointment.end_time)}
        </Row>
        <Row label="Reason">{appointment.reason ?? "Not recorded"}</Row>
        {appointment.notes && <Row label="Notes">{appointment.notes}</Row>}
        {appointment.cancelled_reason && <Row label="Cancelled because">{appointment.cancelled_reason}</Row>}
      </dl>

      {!editable && (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          You can only change your own appointments.
        </p>
      )}

      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {actions.map((act) => (
            <Button
              key={act.to}
              variant={act.primary ? "default" : "outline"}
              disabled={change.isPending}
              onClick={() =>
                change.mutate({ id: appointment.id, status: act.to }, { onSuccess: onClose })
              }
            >
              {act.label}
            </Button>
          ))}
        </div>
      )}

      {editable && canReschedule(appointment.status) && (
        <Button variant="outline" className="w-full" onClick={() => onReschedule(appointment)}>
          Reschedule
        </Button>
      )}

      {editable && canCancel(appointment.status) && (
        <div className="space-y-2 border-t border-border pt-4">
          {!cancelling ? (
            <Button variant="ghost" className="text-destructive" onClick={() => setCancelling(true)}>
              Cancel appointment
            </Button>
          ) : (
            <>
              <Label htmlFor="cancel_reason">Reason (optional)</Label>
              <Textarea id="cancel_reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="flex gap-2">
                <Button variant="destructive" disabled={cancel.isPending} onClick={() => cancel.mutate()}>
                  {cancel.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                  Cancel appointment
                </Button>
                <Button variant="ghost" onClick={() => setCancelling(false)}>
                  Keep it
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function AppointmentDetailsSheet({
  appointment,
  onClose,
  onReschedule,
}: {
  appointment: Appointment | null;
  onClose: () => void;
  onReschedule: (a: Appointment) => void;
}) {
  return (
    <Sheet open={appointment !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Appointment</SheetTitle>
          <SheetDescription>Details and next steps.</SheetDescription>
        </SheetHeader>
        {appointment && (
          <Body appointment={appointment} onClose={onClose} onReschedule={onReschedule} />
        )}
      </SheetContent>
    </Sheet>
  );
}
