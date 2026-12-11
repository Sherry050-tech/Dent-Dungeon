// app/(app)/settings/page.tsx
"use client";

import { PageHeader } from "@/components/layout/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { ClinicProfileCard } from "@/features/settings/clinic-profile-card";
import { useClinicSettings } from "@/features/settings/hooks";
import { PreferencesCard } from "@/features/settings/preferences-card";
import { WorkingHoursCard } from "@/features/settings/working-hours-card";
import { can } from "@/lib/permissions";

export default function SettingsPage() {
  const { user } = useAuth();
  const canEdit = can(user, "settings.edit");
  const q = useClinicSettings();

  return (
    <div className="max-w-3xl">
      <PageHeader title="Clinic settings" subtitle="Details, preferences and opening hours." />
      {!canEdit && (
        <p className="mb-4 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          Only a clinic admin can change these settings.
        </p>
      )}
      {q.isPending ? (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 w-full" />)}</div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : (
        <div className="space-y-4">
          {/* key = server values, so each card resets to the saved data after a save */}
          <ClinicProfileCard key={JSON.stringify(q.data.clinic)} clinic={q.data.clinic} canEdit={canEdit} />
          <PreferencesCard
            key={JSON.stringify([q.data.preferences.currency, q.data.preferences.timezone, q.data.preferences.default_slot_min])}
            prefs={q.data.preferences}
            canEdit={canEdit}
          />
          <WorkingHoursCard key={JSON.stringify(q.data.preferences.working_hours)} hours={q.data.preferences.working_hours} canEdit={canEdit} />
        </div>
      )}
    </div>
  );
}
