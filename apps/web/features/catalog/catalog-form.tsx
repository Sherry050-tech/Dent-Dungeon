// features/catalog/catalog-form.tsx  (add / edit a price list item)
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createCatalogItem, updateCatalogItem } from "./api";
import type { CatalogInput, CatalogItem } from "@/types/api";

type Errors = Partial<Record<keyof CatalogInput, string>>;

function Form({ item, onClose }: { item?: CatalogItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState(item?.code ?? "");
  const [name, setName] = useState(item?.name ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const [price, setPrice] = useState(item?.default_price ?? "");
  const [duration, setDuration] = useState(item?.default_duration_min?.toString() ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [active, setActive] = useState(item?.is_active ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (input: CatalogInput) => (item ? updateCatalogItem(item.id, input) : createCatalogItem(input)),
    onSuccess: () => {
      toast.success(item ? "Treatment updated" : "Treatment added");
      void queryClient.invalidateQueries({ queryKey: queryKeys.catalogAll });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.fields && Object.keys(err.fields).length) {
          setErrors(err.fields as Errors);
          return;
        }
        if (err.status === 409) {
          setErrors({ code: "This code is already used" });
          return;
        }
        setBanner(err.message);
      } else setBanner("Something went wrong");
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!code.trim()) next.code = "Enter a code";
    if (!name.trim()) next.name = "Enter a name";
    if (!/^\d+(\.\d{1,2})?$/.test(price.trim())) next.default_price = "Enter a price like 1500 or 1500.50";
    if (duration && (!/^\d+$/.test(duration) || Number(duration) < 1 || Number(duration) > 480))
      next.default_duration_min = "Enter minutes between 1 and 480";
    setErrors(next);
    setBanner(null);
    if (Object.keys(next).length) return;
    save.mutate({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      default_price: Number(price).toFixed(2),
      category: category.trim() || null,
      description: description.trim() || null,
      default_duration_min: duration ? Number(duration) : null,
      is_active: active,
    });
  }

  const err = (k: keyof CatalogInput) =>
    errors[k] ? <p role="alert" className="mt-1 text-xs text-destructive">{errors[k]}</p> : null;

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{banner}</p>}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label htmlFor="c-code">Code</Label>
          <Input id="c-code" value={code} onChange={(e) => setCode(e.target.value)} className="mt-1.5 uppercase" aria-invalid={!!errors.code} />
          {err("code")}
        </div>
        <div className="col-span-2">
          <Label htmlFor="c-name">Name</Label>
          <Input id="c-name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5" aria-invalid={!!errors.name} />
          {err("name")}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="c-price">Default price</Label>
          <Input id="c-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="mt-1.5" aria-invalid={!!errors.default_price} />
          {err("default_price")}
        </div>
        <div>
          <Label htmlFor="c-dur">Duration (minutes)</Label>
          <Input id="c-dur" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} className="mt-1.5" aria-invalid={!!errors.default_duration_min} />
          {err("default_duration_min")}
        </div>
      </div>
      <div>
        <Label htmlFor="c-cat">Category</Label>
        <Input id="c-cat" value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1.5" placeholder="Restorative, Surgical, ..." />
      </div>
      <div>
        <Label htmlFor="c-desc">Description</Label>
        <Textarea id="c-desc" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1.5" rows={2} />
      </div>
      {item && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4" />
          Active (can be added to patients)
        </label>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {item ? "Save changes" : "Add treatment"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CatalogFormDialog({
  open,
  onOpenChange,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: CatalogItem;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{item ? "Edit treatment" : "Add treatment"}</DialogTitle>
          <DialogDescription>Prices are in the clinic currency.</DialogDescription>
        </DialogHeader>
        {open && <Form key={item?.id ?? "new"} item={item} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
