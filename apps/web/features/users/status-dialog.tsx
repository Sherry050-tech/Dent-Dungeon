// features/users/status-dialog.tsx  (confirm deactivate / reactivate, naming the person)
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { updateStaff } from "./api";
import type { User } from "@/types/api";

export function StatusDialog({ staff, onClose }: { staff: User | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const deactivating = !!staff?.is_active;
  const name = staff ? `${staff.first_name} ${staff.last_name}` : "";

  const m = useMutation({
    mutationFn: () => updateStaff(staff!.id, { is_active: !staff!.is_active }),
    onSuccess: () => {
      toast.success(deactivating ? `${name} was deactivated` : `${name} was reactivated`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.staffAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.doctors });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === "LAST_ADMIN") {
        toast.error("This is your clinic's only active admin. Make someone else an admin first.");
      } else {
        toast.error(err instanceof ApiError ? err.message : "Something went wrong");
      }
      onClose(); // the row stays unchanged
    },
  });

  return (
    <Dialog open={staff !== null} onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{deactivating ? `Deactivate ${name}?` : `Reactivate ${name}?`}</DialogTitle>
          <DialogDescription>
            {deactivating
              ? `${staff?.first_name} will be signed out immediately and cannot log in until you reactivate them. Their history is kept.`
              : `${staff?.first_name} will be able to log in again.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={m.isPending}>Cancel</Button>
          <Button variant={deactivating ? "destructive" : "default"} onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {deactivating ? "Deactivate" : "Reactivate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
