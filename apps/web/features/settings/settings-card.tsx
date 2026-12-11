// features/settings/settings-card.tsx  (shared frame: title, fields, and its own Save button)
"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form-feedback";

export function SettingsCard({
  title,
  description,
  canEdit,
  dirty,
  saving,
  banner,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  canEdit: boolean;
  dirty: boolean;
  saving: boolean;
  banner: string | null;
  onSubmit: () => void;
  children: React.ReactNode;
}) {
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6"
    >
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      <fieldset disabled={!canEdit || saving} className="mt-5 space-y-4 border-0 p-0">
        {children}
      </fieldset>
      {banner && <div className="mt-4"><FormBanner message={banner} /></div>}
      {canEdit && (
        <div className="mt-5 flex justify-end">
          <Button type="submit" disabled={!dirty || saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}
