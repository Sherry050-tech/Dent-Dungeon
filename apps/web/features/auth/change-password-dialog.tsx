// features/auth/change-password-dialog.tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { PasswordInput } from "@/components/ui/password-input";
import { changePassword } from "./api";

const schema = z
  .object({
    current_password: z.string().min(1, "Enter your current password"),
    new_password: z.string().min(8, "Use at least 8 characters"),
    confirm: z.string().min(1, "Repeat the new password"),
  })
  .refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "Passwords do not match" })
  .refine((v) => v.new_password !== v.current_password, {
    path: ["new_password"],
    message: "Choose a password you have not used just now",
  });
type Values = z.infer<typeof schema>;

function Form({ onClose }: { onClose: () => void }) {
  const [banner, setBanner] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { current_password: "", new_password: "", confirm: "" } });

  async function onSubmit(v: Values) {
    setBanner(null);
    try {
      await changePassword(v.current_password, v.new_password);
      toast.success("Password changed");
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "WRONG_PASSWORD") {
          setError("current_password", { message: "Current password is incorrect" });
          return;
        }
        if (err.fields.new_password) {
          setError("new_password", { message: err.fields.new_password });
          return;
        }
        setBanner(err.status === 0 || err.status >= 500 ? "Something went wrong. Please try again." : err.message);
      } else setBanner("Something went wrong. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      <div className="space-y-1.5">
        <Label htmlFor="cp-current">Current password</Label>
        <PasswordInput id="cp-current" autoComplete="current-password" aria-invalid={!!errors.current_password} {...register("current_password")} />
        <FieldError message={errors.current_password?.message} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cp-new">New password</Label>
        <PasswordInput id="cp-new" autoComplete="new-password" aria-invalid={!!errors.new_password} {...register("new_password")} />
        <FieldError message={errors.new_password?.message} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="cp-confirm">Confirm new password</Label>
        <PasswordInput id="cp-confirm" autoComplete="new-password" aria-invalid={!!errors.confirm} {...register("confirm")} />
        <FieldError message={errors.confirm?.message} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Change password
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>You will stay signed in on this device.</DialogDescription>
        </DialogHeader>
        {open && <Form onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
