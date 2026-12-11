// features/settings/use-save-settings.ts
// One save routine for all three cards: toast, refresh settings, refresh the clinic name in the top bar,
// and put server errors (dotted keys like "preferences.timezone") under the right input.
"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/features/auth/auth-provider";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { updateClinicSettings } from "./api";

export function useSaveSettings(opts: {
  onFields: (fields: Record<string, string>) => void;
  onBanner: (message: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const { refreshMe } = useAuth();

  return useMutation({
    mutationFn: updateClinicSettings,
    onMutate: () => {
      opts.onFields({});
      opts.onBanner(null);
    },
    onSuccess: async () => {
      toast.success("Settings saved");
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
      await refreshMe().catch(() => undefined);
    },
    onError: (err) => {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) {
        opts.onFields(err.fields);
        return;
      }
      opts.onBanner(
        err instanceof ApiError && err.status !== 0 && err.status < 500
          ? err.message
          : err instanceof ApiError && err.status === 0
            ? err.message
            : "Something went wrong. Please try again."
      );
    },
  });
}
