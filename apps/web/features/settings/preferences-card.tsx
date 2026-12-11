// features/settings/preferences-card.tsx
"use client";

import { useMemo, useState } from "react";
import { FieldError } from "@/components/ui/form-feedback";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingsCard } from "./settings-card";
import { useSaveSettings } from "./use-save-settings";
import type { Preferences } from "@/types/api";

const CURRENCIES = ["PKR", "USD", "AED", "SAR", "GBP", "EUR"];
const SLOTS = [10, 15, 20, 30, 45, 60];
const FALLBACK_ZONES = ["Asia/Karachi", "Asia/Dubai", "Asia/Riyadh", "Europe/London", "America/New_York", "UTC"];

function timeZones(current: string): string[] {
  const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
  const list = fn ? fn("timeZone") : FALLBACK_ZONES;
  return list.includes(current) ? list : [current, ...list];
}

export function PreferencesCard({ prefs, canEdit }: { prefs: Preferences; canEdit: boolean }) {
  const [currency, setCurrency] = useState(prefs.currency);
  const [tz, setTz] = useState(prefs.timezone);
  const [slot, setSlot] = useState(String(prefs.default_slot_min));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const save = useSaveSettings({ onFields: setErrors, onBanner: setBanner });
  const zones = useMemo(() => timeZones(prefs.timezone), [prefs.timezone]);
  const currencies = CURRENCIES.includes(prefs.currency) ? CURRENCIES : [prefs.currency, ...CURRENCIES];
  const slots = SLOTS.includes(prefs.default_slot_min) ? SLOTS : [prefs.default_slot_min, ...SLOTS];

  const changed = {
    currency: currency !== prefs.currency,
    timezone: tz !== prefs.timezone,
    slot: Number(slot) !== prefs.default_slot_min,
  };

  function submit() {
    save.mutate({
      preferences: {
        ...(changed.currency && { currency }),
        ...(changed.timezone && { timezone: tz }),
        ...(changed.slot && { default_slot_min: Number(slot) }),
      },
    });
  }

  return (
    <SettingsCard
      title="Preferences"
      description="Currency, time zone and the default appointment length."
      canEdit={canEdit}
      dirty={changed.currency || changed.timezone || changed.slot}
      saving={save.isPending}
      banner={banner}
      onSubmit={submit}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="s-currency">Currency</Label>
          <Select value={currency} onValueChange={setCurrency} disabled={!canEdit}>
            <SelectTrigger id="s-currency" className="w-full" aria-invalid={!!errors["preferences.currency"]}><SelectValue /></SelectTrigger>
            <SelectContent>{currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
          </Select>
          <FieldError message={errors["preferences.currency"]} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-slot">Appointment slot length</Label>
          <Select value={slot} onValueChange={setSlot} disabled={!canEdit}>
            <SelectTrigger id="s-slot" className="w-full" aria-invalid={!!errors["preferences.default_slot_min"]}><SelectValue /></SelectTrigger>
            <SelectContent>{slots.map((m) => <SelectItem key={m} value={String(m)}>{m} minutes</SelectItem>)}</SelectContent>
          </Select>
          <FieldError message={errors["preferences.default_slot_min"]} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-tz">Time zone</Label>
        <Select value={tz} onValueChange={setTz} disabled={!canEdit}>
          <SelectTrigger id="s-tz" className="w-full" aria-invalid={!!errors["preferences.timezone"]}><SelectValue /></SelectTrigger>
          <SelectContent className="max-h-72">{zones.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}</SelectContent>
        </Select>
        <FieldError message={errors["preferences.timezone"]} />
      </div>
    </SettingsCard>
  );
}
