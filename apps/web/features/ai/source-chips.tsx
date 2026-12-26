// features/ai/source-chips.tsx  (F24: citations under an assistant answer, click opens the record)
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, FileText, FolderOpen, Loader2, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { downloadDocument } from "@/features/files/api";
import { saveBlob } from "@/features/files/utils";
import type { AiSource, AiSourceKind, PatientDocument } from "@/types/api";

const ICONS: Record<AiSourceKind, typeof FileText> = {
  document: FileText,
  chart_entry: ClipboardList,
  treatment: Stethoscope,
  tooth_case: FolderOpen,
};

const HINTS: Record<AiSourceKind, string> = {
  document: "Download this document",
  chart_entry: "Open this tooth on the dental chart",
  treatment: "Open the treatments tab",
  tooth_case: "Open this case",
};

export function SourceChips({ patientId, sources }: { patientId: string; sources: AiSource[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function open(s: AiSource) {
    switch (s.kind) {
      case "document": {
        setBusy(s.id);
        try {
          // Only id and title are needed to fetch the file.
          const { blob, filename } = await downloadDocument({ id: s.id, title: s.label } as PatientDocument);
          saveBlob(blob, filename);
        } catch (e) {
          toast.error(e instanceof ApiError ? e.message : "Could not open the document");
        } finally {
          setBusy(null);
        }
        return;
      }
      case "chart_entry":
        router.push(`/patients/${patientId}?tab=chart${s.tooth_number ? `&tooth=${s.tooth_number}` : ""}`);
        return;
      case "treatment":
        router.push(`/patients/${patientId}?tab=treatments`);
        return;
      case "tooth_case":
        router.push(`/patients/${patientId}/cases/${s.case_id ?? s.id}`);
        return;
    }
  }

  if (sources.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Sources">
      <span className="text-xs text-muted-foreground">Sources:</span>
      {sources.map((s) => {
        const Icon = ICONS[s.kind];
        return (
          <button
            key={`${s.kind}-${s.id}`}
            type="button"
            title={HINTS[s.kind]}
            onClick={() => void open(s)}
            disabled={busy === s.id}
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            {busy === s.id ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
            <span className="truncate">{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
