// features/chart/case-status.tsx
import { cn } from "@/lib/utils";
import type { ToothCaseStatus } from "@/types/api";

const STYLES: Record<ToothCaseStatus, { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-[#E0F2FE] text-[#0369A1]" },
  in_progress: { label: "In progress", cls: "bg-[#FEF3C7] text-[#B45309]" },
  resolved: { label: "Resolved", cls: "bg-[#DCFCE7] text-[#15803D]" },
  closed: { label: "Closed", cls: "bg-[#F1F5F9] text-[#475569]" },
};

export const isCaseLocked = (s: ToothCaseStatus) => s === "resolved" || s === "closed";

export function CaseStatusBadge({ status, className }: { status: ToothCaseStatus; className?: string }) {
  const s = STYLES[status];
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", s.cls, className)}>
      {s.label}
    </span>
  );
}
