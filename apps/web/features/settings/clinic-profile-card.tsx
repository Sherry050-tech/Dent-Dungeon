// features/settings/clinic-profile-card.tsx
"use client";

import { useState } from "react";
import { FieldError } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SettingsCard } from "./settings-card";
import { useSaveSettings } from "./use-save-settings";
import type { Clinic } from "@/types/api";

export function ClinicProfileCard({ clinic, canEdit }: { clinic: Clinic; canEdit: boolean }) {
  const [name, setName] = useState(clinic.name);
  const [address, setAddress] = useState(clinic.address ?? "");
  const [phone, setPhone] = useState(clinic.phone ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const save = useSaveSettings({ onFields: setErrors, onBanner: setBanner });

  const changed = {
    name: name.trim() !== clinic.name,
    address: address.trim() !== (clinic.address ?? ""),
    phone: phone.trim() !== (clinic.phone ?? ""),
  };

  function submit() {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next["clinic.name"] = "Clinic name must be at least 2 characters";
    setErrors(next);
    if (Object.keys(next).length) return;
    save.mutate({
      clinic: {
        ...(changed.name && { name: name.trim() }),
        ...(changed.address && { address: address.trim() || null }),
        ...(changed.phone && { phone: phone.trim() || null }),
      },
    });
  }

  return (
    <SettingsCard
      title="Clinic profile"
      description="Shown on printed documents and in the top bar."
      canEdit={canEdit}
      dirty={changed.name || changed.address || changed.phone}
      saving={save.isPending}
      banner={banner}
      onSubmit={submit}
    >
      <div className="space-y-1.5">
        <Label htmlFor="s-name">Clinic name</Label>
        <Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors["clinic.name"]} />
        <FieldError message={errors["clinic.name"]} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-address">Address</Label>
        <Input id="s-address" value={address} onChange={(e) => setAddress(e.target.value)} aria-invalid={!!errors["clinic.address"]} />
        <FieldError message={errors["clinic.address"]} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-phone">Phone</Label>
        <Input id="s-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors["clinic.phone"]} />
        <FieldError message={errors["clinic.phone"]} />
      </div>
    </SettingsCard>
  );
}
