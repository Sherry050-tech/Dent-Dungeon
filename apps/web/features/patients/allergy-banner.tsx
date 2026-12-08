// features/patients/allergy-banner.tsx
// Red banner at the top of the profile. Safety critical: only shown when allergies are recorded.
import { AlertTriangle } from "lucide-react";

export function AllergyBanner({ allergies }: { allergies: string | null }) {
  if (!allergies || !allergies.trim()) return null;
  return (
    <div
      role="alert"
      className="mb-6 flex items-start gap-3 rounded-xl border border-[#BE123C]/30 bg-[#FFE4E6] px-4 py-3 text-[#9F1239]"
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-semibold">Allergies</p>
        <p className="whitespace-pre-wrap break-words text-sm">{allergies}</p>
      </div>
    </div>
  );
}
