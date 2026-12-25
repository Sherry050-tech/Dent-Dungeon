// features/chart/tooth-icon.tsx
// A tooth drawn as five regions (four sides + centre). Used small in the grid and large in the side panel.
// Orientation: mesial points to the midline. Upper teeth show buccal on top; lower teeth show lingual on top.
import { cn } from "@/lib/utils";
import { isAnterior, parseTooth } from "@/features/treatments/tooth";

export function surfaceLayout(tooth: number) {
  const t = parseTooth(tooth);
  const quadrant = t?.quadrant ?? 1;
  const lower = quadrant === 3 || quadrant === 4 || quadrant === 7 || quadrant === 8;
  const leftHalfOfChart = quadrant === 1 || quadrant === 4 || quadrant === 5 || quadrant === 8;
  return {
    top: lower ? "L" : "B",
    bottom: lower ? "B" : "L",
    left: leftHalfOfChart ? "D" : "M",
    right: leftHalfOfChart ? "M" : "D",
    center: isAnterior(tooth) ? "I" : "O",
  };
}

const REGIONS = {
  top: "0,0 40,0 28,12 12,12",
  bottom: "0,40 40,40 28,28 12,28",
  left: "0,0 12,12 12,28 0,40",
  right: "40,0 40,40 28,28 28,12",
} as const;

export function ToothIcon({
  tooth,
  fills,
  stroke = "#94A3B8",
  dashed,
  selectedSurface,
  onSurfaceClick,
  className,
  title,
}: {
  tooth: number;
  fills: Record<string, string>; // surface letter -> fill colour (missing = white)
  stroke?: string;
  dashed?: boolean;
  selectedSurface?: string | null;
  onSurfaceClick?: (surface: string) => void;
  className?: string;
  title?: string;
}) {
  const layout = surfaceLayout(tooth);
  const interactive = !!onSurfaceClick;

  function region(letter: string, node: React.ReactElement<React.SVGProps<SVGElement>>) {
    const isSel = selectedSurface === letter;
    return (
      <g
        key={letter}
        role={interactive ? "button" : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? `Surface ${letter}` : undefined}
        aria-pressed={interactive ? isSel : undefined}
        className={interactive ? "cursor-pointer outline-none focus-visible:opacity-80" : undefined}
        onClick={interactive ? () => onSurfaceClick(letter) : undefined}
        onKeyDown={
          interactive
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSurfaceClick(letter);
                }
              }
            : undefined
        }
      >
        {node}
      </g>
    );
  }

  const common = (letter: string) => ({
    fill: fills[letter] ?? "#FFFFFF",
    stroke: selectedSurface === letter ? "#0F766E" : stroke,
    strokeWidth: selectedSurface === letter ? 3 : 1.2,
    strokeDasharray: dashed ? "3 2" : undefined,
  });

  return (
    <svg viewBox="0 0 40 40" className={cn("block", className)} role="img" aria-label={title ?? `Tooth ${tooth}`}>
      {region(layout.top, <polygon points={REGIONS.top} {...common(layout.top)} />)}
      {region(layout.bottom, <polygon points={REGIONS.bottom} {...common(layout.bottom)} />)}
      {region(layout.left, <polygon points={REGIONS.left} {...common(layout.left)} />)}
      {region(layout.right, <polygon points={REGIONS.right} {...common(layout.right)} />)}
      {region(layout.center, <rect x="12" y="12" width="16" height="16" {...common(layout.center)} />)}
    </svg>
  );
}
