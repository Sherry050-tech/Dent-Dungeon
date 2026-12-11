// features/users/staff-dialog.tsx  (add staff, with a one-time credentials panel; or edit)
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createStaff, updateStaff } from "./api";
import { generatePassword } from "./password";
import type { Role, UpdateStaffInput, User } from "@/types/api";

const ROLES: { value: Role; label: string }[] = [
  { value: "admin", label: "Admin" },
  { value: "doctor", label: "Doctor" },
  { value: "receptionist", label: "Receptionist" },
];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Credentials({ name, email, password, onDone }: { name: string; email: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Dent-Dungeon login\nEmail: ${email}\nTemporary password: ${password}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Select the text and copy it by hand.");
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm">
        Share these login details with <span className="font-medium">{name}</span>. They can change the password from the
        user menu after signing in. The password is shown only this once.
      </p>
      <dl className="space-y-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
        <div><dt className="text-xs text-muted-foreground">Email</dt><dd className="break-all font-medium">{email}</dd></div>
        <div><dt className="text-xs text-muted-foreground">Temporary password</dt><dd className="font-mono font-medium">{password}</dd></div>
      </dl>
      <DialogFooter>
        <Button variant="outline" onClick={copy}>
          {copied ? <Check className="mr-2 h-4 w-4" aria-hidden="true" /> : <Copy className="mr-2 h-4 w-4" aria-hidden="true" />}
          {copied ? "Copied" : "Copy details"}
        </Button>
        <Button onClick={onDone}>Done</Button>
      </DialogFooter>
    </div>
  );
}

function Form({ staff, onClose }: { staff?: User; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [first, setFirst] = useState(staff?.first_name ?? "");
  const [last, setLast] = useState(staff?.last_name ?? "");
  const [email, setEmail] = useState(staff?.email ?? "");
  const [role, setRole] = useState<Role>(staff?.role ?? "receptionist");
  const [practitioner, setPractitioner] = useState(staff?.is_practitioner ?? false);
  const [password, setPassword] = useState(() => (staff ? "" : generatePassword()));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);

  const done = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.staffAll });
    void queryClient.invalidateQueries({ queryKey: queryKeys.doctors });
  };

  const save = useMutation({
    mutationFn: async () => {
      if (staff) {
        const patch: UpdateStaffInput = {};
        if (first.trim() !== staff.first_name) patch.first_name = first.trim();
        if (last.trim() !== staff.last_name) patch.last_name = last.trim();
        if (role !== staff.role) patch.role = role;
        if (practitioner !== staff.is_practitioner) patch.is_practitioner = practitioner;
        if (Object.keys(patch).length === 0) return null;
        return updateStaff(staff.id, patch);
      }
      return createStaff({
        first_name: first.trim(),
        last_name: last.trim(),
        email: email.trim().toLowerCase(),
        temporary_password: password,
        role,
        is_practitioner: practitioner,
      });
    },
    onSuccess: (res) => {
      if (staff) {
        if (res) toast.success("Changes saved");
        done();
        onClose();
        return;
      }
      done();
      setCreated({ name: first.trim(), email: email.trim().toLowerCase(), password });
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.code === "EMAIL_TAKEN") return setErrors({ email: "This email is already registered." });
        if (err.code === "LAST_ADMIN")
          return setBanner("This is your clinic's only active admin. Make someone else an admin first.");
        if (Object.keys(err.fields).length) return setErrors(err.fields);
        return setBanner(err.status === 0 || err.status < 500 ? err.message : "Something went wrong. Please try again.");
      }
      setBanner("Something went wrong. Please try again.");
    },
  });

  function chooseRole(r: Role) {
    setRole(r);
    if (r === "doctor") setPractitioner(true); // doctors always treat patients
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!first.trim()) next.first_name = "Enter a first name";
    if (!last.trim()) next.last_name = "Enter a last name";
    if (!staff && !EMAIL.test(email.trim())) next.email = "Enter a valid email address";
    if (!staff && password.length < 8) next.temporary_password = "Use at least 8 characters";
    setErrors(next);
    setBanner(null);
    if (Object.keys(next).length) return;
    save.mutate();
  }

  if (created) return <Credentials {...created} onDone={onClose} />;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="st-first">First name</Label>
          <Input id="st-first" value={first} onChange={(e) => setFirst(e.target.value)} aria-invalid={!!errors.first_name} />
          <FieldError message={errors.first_name} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="st-last">Last name</Label>
          <Input id="st-last" value={last} onChange={(e) => setLast(e.target.value)} aria-invalid={!!errors.last_name} />
          <FieldError message={errors.last_name} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="st-email">Email</Label>
        {staff ? (
          <p id="st-email" className="text-sm text-muted-foreground">{staff.email} (cannot be changed)</p>
        ) : (
          <>
            <Input id="st-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />
            <FieldError message={errors.email} />
          </>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="st-role">Role</Label>
        <Select value={role} onValueChange={(v) => chooseRole(v as Role)}>
          <SelectTrigger id="st-role" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}</SelectContent>
        </Select>
        <FieldError message={errors.role} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="h-4 w-4"
          checked={practitioner}
          disabled={role === "doctor"}
          onChange={(e) => setPractitioner(e.target.checked)}
        />
        Treats patients
      </label>

      {!staff && (
        <div className="space-y-1.5">
          <Label htmlFor="st-pw">Temporary password</Label>
          <div className="flex gap-2">
            <Input id="st-pw" className="font-mono" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.temporary_password} />
            <Button type="button" variant="outline" size="icon" aria-label="Generate a new password" onClick={() => setPassword(generatePassword())}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Copy password"
              onClick={() => navigator.clipboard?.writeText(password).then(() => toast.success("Password copied"), () => toast.error("Could not copy"))}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <FieldError message={errors.temporary_password} />
        </div>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {staff ? "Save changes" : "Add staff"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function StaffDialog({
  open,
  onOpenChange,
  staff,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff?: User;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{staff ? `Edit ${staff.first_name} ${staff.last_name}` : "Add staff"}</DialogTitle>
          <DialogDescription>
            {staff ? "Change the name, role or whether they treat patients." : "Create a login for a member of your team."}
          </DialogDescription>
        </DialogHeader>
        {open && <Form key={staff?.id ?? "new"} staff={staff} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
