// app/(app)/patients/[patientId]/cases/[caseId]/page.tsx
"use client";

import { useParams } from "next/navigation";
import { CaseView } from "@/features/chart/case-view";

export default function CasePage() {
  const { patientId, caseId } = useParams<{ patientId: string; caseId: string }>();
  return <CaseView patientId={patientId} caseId={caseId} />;
}
