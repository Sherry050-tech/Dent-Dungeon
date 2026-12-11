// lib/form-errors.ts
// Generic mapping of an API error onto a react-hook-form form.
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/lib/api";

/**
 * Puts server field errors under the right inputs and returns a banner message
 * for anything that does not belong to a single field (or null if nothing is left).
 */
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fieldNames: readonly string[]
): string | null {
  if (!(err instanceof ApiError)) return "Something went wrong. Please try again.";
  if (err.status === 0) return "Cannot reach the server. Check your connection.";

  if (err.code === "VALIDATION_ERROR" || Object.keys(err.fields).length > 0) {
    const leftovers: string[] = [];
    for (const [key, message] of Object.entries(err.fields)) {
      if (fieldNames.includes(key)) setError(key as Path<T>, { message });
      else leftovers.push(message);
    }
    return leftovers.length ? leftovers.join(" ") : null;
  }

  if (err.status >= 500) return "Something went wrong. Please try again.";
  return err.message;
}
