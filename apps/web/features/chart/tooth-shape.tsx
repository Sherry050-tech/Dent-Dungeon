// features/chart/tooth-shape.tsx
// A real tooth silhouette for the chart grid: incisor, canine, premolar or molar, with roots.
// Upper teeth have roots pointing up, lower teeth are flipped. The fill carries the condition colour.
// The five-surface diagram (ToothIcon) stays in the side panel, where surfaces are picked.
import { cn } from "@/lib/utils";
import { parseTooth } from "@/features/treatments/tooth";

type Kind = "incisor" | "canine" | "premolar" | "molar";

// Drawn in a 40 x 48 box with the roots at the top (upper arch).
const PATHS: Record<Kind, string> = {
  molar:
    "M4 30 C4 24 8 21 13 21 C14 14 12 9 11 5 C11 2 15 1 16 5 C18 10 19 16 20 21 C21 16 22 10 24 5 C25 1 29 2 29 5 C28 9 26 14 27 21 C32 21 36 24 36 30 C36 38 35 45 30 45 C26 45 25 38 20 38 C15 38 14 45 10 45 C5 45 4 38 4 30 Z",
  premolar:
    "M8 30 C8 24 12 21 16 21 C16.5 14 17.5 8 18 4 C18.5 1 21.5 1 22 4 C22.5 8 23.5 14 24 21 C28 21 32 24 32 30 C32 38 31 45 26 45 C23 45 22 40 20 40 C18 40 17 45 14 45 C9 45 8 38 8 30 Z",
  canine:
    "M9 32 C9 25 13 21 17 21 C17.5 14 18 8 18.5 4 C19 1 21 1 21.5 4 C22 8 22.5 14 23 21 C27 21 31 25 31 32 C31 38 25 45 20 47 C15 45 9 38 9 32 Z",
  incisor:
    "M8 30 C8 25 12 21 16 21 C16.5 14 17.5 8 18 4 C18.5 1 21.5 1 22 4 C22.5 8 23.5 14 24 21 C28 21 32 25 32 30 L32 41 C32 44 30 45 28 45 L12 45 C10 45 8 44 8 41 Z",
};

export function toothKind(tooth: number): Kind {
  const t = parseTooth(tooth);
  const pos = tooth % 10;
  const primary = (t?.quadrant ?? 1) >= 5;
  if (pos <= 2) return "incisor";
  if (pos === 3) return "canine";
  if (primary) return "molar"; // baby teeth have no premolars
  return pos <= 5 ? "premolar" : "molar";
}

export function isUpperTooth(tooth: number): boolean {
  const q = parseTooth(tooth)?.quadrant ?? 1;
  return q === 1 || q === 2 || q === 5 || q === 6;
}

export function ToothShape({
  tooth,
  fill,
  dashed,
  className,
  title,
}: {
  tooth: number;
  fill: string;
  dashed?: boolean;
  className?: string;
  title?: string;
}) {
  const upper = isUpperTooth(tooth);
  return (
    <svg viewBox="0 0 40 48" className={cn("block", className)} role="img" aria-label={title ?? `Tooth ${tooth}`}>
      <g transform={upper ? undefined : "translate(0 48) scale(1 -1)"}>
        <path
          d={PATHS[toothKind(tooth)]}
          fill={fill}
          stroke="#64748B"
          strokeWidth={1.4}
          strokeLinejoin="round"
          strokeDasharray={dashed ? "3 2" : undefined}
        />
      </g>
    </svg>
  );
}
