// features/patients/duplicate-dialog.tsx
"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateOnly } from "@/lib/format";
import type { DuplicateMatch } from "@/types/api";

export function DuplicateDialog({
  matches,
  busy,
  onCreateAnyway,
  onClose,
  onOpenExisting,
}: {
  matches: DuplicateMatch[] | null;
  busy: boolean;
  onCreateAnyway: () => void;
  onClose: () => void;
  onOpenExisting: () => void; // lets the parent close its own dialog before navigating
}) {
  return (
    <Dialog open={matches !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>This patient may already exist</DialogTitle>
          <DialogDescription>
            We found someone with the same name and the same date of birth or phone.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-2">
          {(matches ?? []).map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {m.first_name} {m.last_name}{" "}
                  <span className="font-normal text-muted-foreground">{m.patient_number}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {[m.phone, m.date_of_birth ? formatDateOnly(m.date_of_birth) : null]
                    .filter(Boolean)
                    .join(" · ") || "No phone or date of birth"}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/patients/${m.id}`} onClick={onOpenExisting}>
                  Open existing
                </Link>
              </Button>
            </li>
          ))}
        </ul>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={onCreateAnyway} disabled={busy}>
            {busy && <Loader2 className="animate-spin" aria-hidden="true" />}
            Create anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}