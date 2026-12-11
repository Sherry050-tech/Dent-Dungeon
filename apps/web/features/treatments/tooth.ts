// features/treatments/tooth.ts
// FDI tooth numbering and surface rules. Pure functions, no React: the 3D chart (Phase 3) reuses them.
//   Adult: 11-18, 21-28, 31-38, 41-48.  Baby: 51-55, 61-65, 71-75, 81-85.

export const SURFACE_ORDER = "MODBLI";

export function parseTooth(n: number): { quadrant: number; position: number; baby: boolean } | null {
  if (!Number.isInteger(n)) return null;
  const quadrant = Math.floor(n / 10);
  const position = n % 10;
  if (quadrant >= 1 && quadrant <= 4 && position >= 1 && position <= 8) {
    return { quadrant, position, baby: false };
  }
  if (quadrant >= 5 && quadrant <= 8 && position >= 1 && position <= 5) {
    return { quadrant, position, baby: true };
  }
  return null;
}

export const isValidTooth = (n: number) => parseTooth(n) !== null;

/** Front teeth (incisors and canines): positions 1 to 3. The rest are back teeth. */
export function isAnterior(n: number): boolean {
  const t = parseTooth(n);
  return !!t && t.position <= 3;
}

/** Surfaces that exist on this tooth, in the canonical order M O D B L I. */
export function allowedSurfaces(n: number): string[] {
  return isAnterior(n) ? ["M", "D", "B", "L", "I"] : ["M", "O", "D", "B", "L"];
}

export function canonicalSurfaces(letters: string[]): string {
  return SURFACE_ORDER.split("")
    .filter((s) => letters.includes(s))
    .join("");
}

export function normalizeSurfaces(
  tooth: number | null,
  text: string
): { ok: true; value: string | null } | { ok: false; error: string } {
  const letters = text.toUpperCase().split("").filter(Boolean);
  if (letters.length === 0) return { ok: true, value: null };
  if (tooth === null) return { ok: false, error: "Choose a tooth before choosing surfaces" };
  if (new Set(letters).size !== letters.length) return { ok: false, error: "Each surface can appear only once" };
  const allowed = allowedSurfaces(tooth);
  const bad = letters.find((l) => !allowed.includes(l));
  if (bad) {
    return {
      ok: false,
      error:
        bad === "O" || bad === "I"
          ? bad === "O"
            ? "O (occlusal) is only for back teeth"
            : "I (incisal) is only for front teeth"
          : `Surface ${bad} is not valid`,
    };
  }
  return { ok: true, value: canonicalSurfaces(letters) };
}

// Chart layout, as seen on a standard chart (patient's right side on the left).
function range(from: number, to: number): number[] {
  const step = from <= to ? 1 : -1;
  const out: number[] = [];
  for (let n = from; n !== to + step; n += step) out.push(n);
  return out;
}

export const ADULT_QUADRANTS = {
  upperRight: { label: "Upper right", teeth: range(18, 11) },
  upperLeft: { label: "Upper left", teeth: range(21, 28) },
  lowerRight: { label: "Lower right", teeth: range(48, 41) },
  lowerLeft: { label: "Lower left", teeth: range(31, 38) },
};

export const BABY_QUADRANTS = {
  upperRight: { label: "Upper right", teeth: range(55, 51) },
  upperLeft: { label: "Upper left", teeth: range(61, 65) },
  lowerRight: { label: "Lower right", teeth: range(85, 81) },
  lowerLeft: { label: "Lower left", teeth: range(71, 75) },
};

export function toothLabel(tooth: number | null, surfaces: string | null): string {
  if (tooth === null) return "No specific tooth";
  return surfaces ? `${tooth} ${surfaces}` : String(tooth);
}