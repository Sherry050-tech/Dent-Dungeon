// features/appointments/utils.ts
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { queryKeys } from "@/lib/query-keys";
import { updateAppointment } from "./api";
import type { AppointmentConflict, AppointmentStatus } from "@/types/api";
import { ApiError } from "@/lib/api";

// The next status buttons shown for each status (cancel and reschedule are handled separately).
export const STATUS_ACTIONS: Record<
  AppointmentStatus,
  { label: string; to: AppointmentStatus; primary?: boolean }[]
> = {
  scheduled: [
    { label: "Confirm", to: "confirmed" },
    { label: "Start", to: "in_progress", primary: true },
    { label: "No-show", to: "no_show" },
  ],
  confirmed: [
    { label: "Start", to: "in_progress", primary: true },
    { label: "No-show", to: "no_show" },
  ],
  in_progress: [{ label: "Complete", to: "completed", primary: true }],
  completed: [],
  cancelled: [],
  no_show: [],
};

export const canReschedule = (s: AppointmentStatus) => s === "scheduled" || s === "confirmed";
export const canCancel = canReschedule;

export const DURATIONS = [15, 20, 30, 45, 60, 90];

export function useChangeStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: AppointmentStatus }) =>
      updateAppointment(id, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.appointmentsAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not change the status");
    },
  });
}

export function invalidateAppointments(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.appointmentsAll });
  void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard });
  void queryClient.invalidateQueries({ queryKey: queryKeys.patientsAll });
}

export function conflictPatientName(c: AppointmentConflict): string | null {
  if (c.patient_name) return c.patient_name;
  if (typeof c.patient === "string") return c.patient;
  if (c.patient) return `${c.patient.first_name} ${c.patient.last_name}`;
  return null;
}

// Soft block colors for calendar events (same palette as the status badges).
export const EVENT_CLASSES: Record<AppointmentStatus, string> = {
  scheduled: "bg-[#E0F2FE] text-[#0369A1] border-[#0369A1]",
  confirmed: "bg-[#CCFBF1] text-[#0F766E] border-[#0F766E]",
  in_progress: "bg-[#FEF3C7] text-[#B45309] border-[#B45309]",
  completed: "bg-[#DCFCE7] text-[#15803D] border-[#15803D]",
  cancelled: "bg-[#F1F5F9] text-[#475569] border-[#475569] line-through",
  no_show: "bg-[#FFE4E6] text-[#BE123C] border-[#BE123C]",
};