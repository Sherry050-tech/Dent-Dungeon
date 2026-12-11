// features/appointments/booking-dialog.tsx
// Book a new appointment, or reschedule an existing one. Times are entered in the CLINIC's zone.
"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { dateKeyInTz, hhmm, minutesIntoDay, timeToMinutes, toIsoUtc, weekdayKeyOf } from "@/lib/tz";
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
import { PatientPicker, type PatientPick } from "@/components/ui/patient-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat, useClinicSettings } from "@/features/settings/hooks";
import { listDoctors } from "@/features/users/api";
import { createAppointment, getAvailability, updateAppointment } from "./api";
import { DURATIONS, conflictPatientName, invalidateAppointments } from "./utils";
import type { Appointment, AppointmentConflict } from "@/types/api";

export interface BookingInitial {
  patient?: PatientPick;
  doctorId?: string;
  date?: string; // YYYY-MM-DD in the clinic zone
  time?: string; // HH:MM in the clinic zone
}

function BookingForm({
  appointment,
  initial,
  onClose,
}: {
  appointment?: Appointment;
  initial?: BookingInitial;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { tz, time: fmtTime } = useClinicFormat();
  const settings = useClinicSettings();
  const doctorsQuery = useQuery({ queryKey: queryKeys.doctors, queryFn: listDoctors });
  const doctors = doctorsQuery.data?.items ?? [];

  const editing = !!appointment;
  const startMinutes = appointment ? minutesIntoDay(appointment.start_time, tz) : null;
  const existingDuration = appointment
    ? Math.round((new Date(appointment.end_time).getTime() - new Date(appointment.start_time).getTime()) / 60000)
    : 30;

  const [patient, setPatient] = useState<PatientPick | null>(
    appointment
      ? {
          id: appointment.patient.id,
          first_name: appointment.patient.first_name,
          last_name: appointment.patient.last_name,
          patient_number: appointment.patient.patient_number,
        }
      : initial?.patient ?? null
  );
  const [doctorId, setDoctorId] = useState(
    appointment?.doctor.id ?? initial?.doctorId ?? (user?.role === "doctor" ? user.id : "")
  );
  const [date, setDate] = useState(
    appointment ? dateKeyInTz(appointment.start_time, tz) : initial?.date ?? dateKeyInTz(new Date(), tz)
  );
  const [time, setTime] = useState(
    startMinutes !== null ? hhmm(startMinutes) : initial?.time ?? ""
  );
  const [duration, setDuration] = useState(existingDuration);
  const [reason, setReason] = useState(appointment?.reason ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A solo dentist has one choice: pick it automatically.
  const did = doctorId || (doctors.length === 1 ? doctors[0].id : "");
  const doctorLocked = user?.role === "doctor";
  const doctorName = (id: string) => {
    const d = doctors.find((x) => x.id === id) ?? (appointment?.doctor.id === id ? appointment.doctor : null);
    return d ? `Dr ${d.first_name} ${d.last_name}` : "The dentist";
  };

  const availability = useQuery({
    queryKey: queryKeys.availability(did, date, duration),
    queryFn: () => getAvailability(did, date, duration),
    enabled: !!did && !!date,
  });

  // Amber note (never blocks saving): outside the clinic's working hours.
  let outsideHours = false;
  const hours = settings.data?.preferences.working_hours[weekdayKeyOf(date || "2026-01-05")];
  if (time && date && settings.data) {
    const s = timeToMinutes(time);
    outsideHours = !hours || s < timeToMinutes(hours[0]) || s + duration > timeToMinutes(hours[1]);
  }

  async function submit() {
    const next: Record<string, string> = {};
    if (!patient) next.patient_id = "Choose a patient";
    if (!did) next.doctor_id = "Choose a dentist";
    if (!date) next.date = "Choose a date";
    if (!time) next.time = "Choose a time";
    setErrors(next);
    setBanner(null);
    setConflict(null);
    if (Object.keys(next).length) return;

    const startIso = toIsoUtc(date, time, tz);
    const endIso = new Date(new Date(startIso).getTime() + duration * 60000).toISOString();
    setBusy(true);
    try {
      if (appointment) {
        await updateAppointment(appointment.id, {
          start_time: startIso,
          end_time: endIso,
          ...(did !== appointment.doctor.id ? { doctor_id: did } : {}),
          reason: reason.trim() || null,
        });
        toast.success("Appointment rescheduled");
      } else {
        await createAppointment({
          patient_id: patient!.id,
          doctor_id: did,
          start_time: startIso,
          end_time: endIso,
          reason: reason.trim() || null,
        });
        toast.success("Appointment booked");
      }
      invalidateAppointments(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["availability"] });
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "APPOINTMENT_CONFLICT") {
        const list = (err.data as { conflicts?: AppointmentConflict[] } | undefined)?.conflicts ?? [];
        const c = list[0];
        setConflict(
          c
            ? `${doctorName(did)} is busy from ${fmtTime(c.start_time)} to ${fmtTime(c.end_time)}${
                conflictPatientName(c) ? ` with ${conflictPatientName(c)}` : ""
              }. Pick another time.`
            : `${doctorName(did)} is busy at that time. Pick another time.`
        );
      } else if (err instanceof ApiError) {
        const mapped: Record<string, string> = {};
        const leftovers: string[] = [];
        for (const [k, v] of Object.entries(err.fields)) {
          if (k === "start_time" || k === "end_time") mapped.time = v;
          else if (["patient_id", "doctor_id"].includes(k)) mapped[k] = v;
          else leftovers.push(v);
        }
        setErrors(mapped);
        setBanner(
          leftovers.length || Object.keys(mapped).length === 0
            ? leftovers.join(" ") || err.message
            : null
        );
      } else {
        setBanner("Something went wrong. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  }

  const durations = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b);
  const slots = availability.data?.slots ?? [];

  return (
    <div className="space-y-4">
      {banner && <FormBanner message={banner} />}
      {conflict && (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{conflict}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Patient</Label>
        <PatientPicker value={patient} onChange={setPatient} disabled={editing} invalid={!!errors.patient_id} />
        <FieldError message={errors.patient_id} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bk_doctor">Dentist</Label>
        <Select value={did} onValueChange={setDoctorId} disabled={doctorLocked}>
          <SelectTrigger id="bk_doctor" className="w-full" aria-invalid={!!errors.doctor_id}>
            <SelectValue placeholder={doctorsQuery.isPending ? "Loading..." : "Choose a dentist"} />
          </SelectTrigger>
          <SelectContent>
            {doctors.map((d) => (
              <SelectItem key={d.id} value={d.id}>
                Dr {d.first_name} {d.last_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError message={errors.doctor_id} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="bk_date">Date</Label>
          <Input id="bk_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.date} />
          <FieldError message={errors.date} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bk_time">Start time</Label>
          <Input id="bk_time" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={!!errors.time} />
          <FieldError message={errors.time} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bk_duration">Duration</Label>
          <Select value={String(duration)} onValueChange={(v) => setDuration(Number(v))}>
            <SelectTrigger id="bk_duration" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {durations.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d} minutes
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Free slots: one click sets the time */}
      {did && date && (
        <div className="space-y-1.5">
          <p className="text-[13px] font-medium">Free times</p>
          {availability.isPending ? (
            <p className="text-sm text-muted-foreground">Checking the schedule...</p>
          ) : availability.isError ? (
            <p className="text-sm text-muted-foreground">Could not load free times.</p>
          ) : availability.data.closed ? (
            <p className="text-sm text-muted-foreground">The clinic is closed on this day.</p>
          ) : slots.length === 0 ? (
            <p className="text-sm text-muted-foreground">No free times left on this day.</p>
          ) : (
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {slots.map((s) => {
                const label = fmtTime(s.start_time);
                return (
                  <Button
                    key={s.start_time}
                    type="button"
                    size="sm"
                    variant={label === time ? "default" : "outline"}
                    className="tabular-nums"
                    onClick={() => setTime(label)}
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {outsideHours && (
        <p className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#FEF3C7] p-3 text-sm text-[#B45309]">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          This is outside your clinic&apos;s working hours. You can still save it.
        </p>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="bk_reason">Reason</Label>
        <Input id="bk_reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: toothache, checkup" maxLength={255} />
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="button" onClick={submit} disabled={busy}>
          {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
          {editing ? "Save new time" : "Book appointment"}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function BookingDialog({
  open,
  onOpenChange,
  appointment,
  initial,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment?: Appointment; // present = reschedule
  initial?: BookingInitial;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{appointment ? "Reschedule appointment" : "Book appointment"}</DialogTitle>
          <DialogDescription>
            {appointment ? "Pick a new time for this appointment." : "Choose a patient, a dentist and a time."}
          </DialogDescription>
        </DialogHeader>
        {/* Rendered only while open, so the form is fresh every time */}
        {open && (
          <BookingForm
            appointment={appointment}
            initial={initial}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}