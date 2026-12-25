// features/files/image-dialog.tsx  (upload a new image, or edit an existing one's details)
"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError, FormBanner } from "@/components/ui/form-feedback";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listToothCases } from "@/features/chart/api";
import { updateImage, uploadImage } from "./api";
import { Dropzone } from "./dropzone";
import { ToothMultiSelect } from "./tooth-multi-select";
import { IMAGE_TYPES, fileErrorMessage } from "./utils";
import type { ImageType, PatientImage } from "@/types/api";

const NO_CASE = "none";

function Form({
  patientId,
  image,
  initialTeeth,
  onClose,
}: {
  patientId: string;
  image?: PatientImage;
  initialTeeth: number[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [type, setType] = useState<ImageType>(image?.image_type ?? "xray_periapical");
  const [teeth, setTeeth] = useState<number[]>(image?.tooth_numbers ?? initialTeeth);
  const [taken, setTaken] = useState(image?.taken_at ?? "");
  const [notes, setNotes] = useState(image?.notes ?? "");
  const [caseId, setCaseId] = useState(image?.tooth_case_id ?? NO_CASE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const cases = useQuery({ queryKey: queryKeys.toothCases(patientId), queryFn: () => listToothCases(patientId) });
  const caseOptions = (cases.data ?? []).filter((c) => c.status !== "closed" || c.id === image?.tooth_case_id);

  const save = useMutation({
    mutationFn: () => {
      const common = {
        image_type: type,
        tooth_numbers: teeth,
        tooth_case_id: caseId === NO_CASE ? null : caseId,
        taken_at: taken || null,
        notes: notes.trim() || null,
      };
      return image ? updateImage(image.id, common) : uploadImage(patientId, { file: file!, ...common });
    },
    onSuccess: () => {
      toast.success(image ? "Image updated" : "Image uploaded");
      void queryClient.invalidateQueries({ queryKey: queryKeys.imagesAll(patientId) });
      void queryClient.invalidateQueries({ queryKey: ["tooth-case", patientId] });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.code === "FILE_TOO_LARGE" || err.code === "UNSUPPORTED_FILE_TYPE") {
          return setFileError(fileErrorMessage(err.code, err.message, "image"));
        }
        if (Object.keys(err.fields).length) return setErrors(err.fields);
        return setBanner(err.status === 0 || err.status < 500 ? err.message : "Something went wrong. Please try again.");
      }
      setBanner("Something went wrong. Please try again.");
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    setErrors({});
    if (!image && !file) return setFileError("Choose an image to upload");
    save.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      {!image && <Dropzone kind="image" file={file} onFile={setFile} error={fileError} onError={setFileError} disabled={save.isPending} />}

      <div className="space-y-1.5">
        <Label htmlFor="i-type">Image type</Label>
        <Select value={type} onValueChange={(v) => setType(v as ImageType)}>
          <SelectTrigger id="i-type" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{IMAGE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
        </Select>
        <FieldError message={errors.image_type} />
      </div>

      <div className="space-y-1.5">
        <Label>Teeth shown (optional, pick several for a bitewing)</Label>
        <ToothMultiSelect value={teeth} onChange={setTeeth} disabled={save.isPending} />
        <FieldError message={errors.tooth_numbers} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="i-date">Date taken</Label>
          <Input id="i-date" type="date" value={taken} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setTaken(e.target.value)} />
          <FieldError message={errors.taken_at} />
        </div>
        {caseOptions.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="i-case">Case (optional)</Label>
            <Select value={caseId} onValueChange={setCaseId}>
              <SelectTrigger id="i-case" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CASE}>No case</SelectItem>
                {caseOptions.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
              </SelectContent>
            </Select>
            <FieldError message={errors.tooth_case_id} />
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="i-notes">Notes</Label>
        <Textarea id="i-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <FieldError message={errors.notes} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {image ? "Save changes" : "Upload image"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ImageDialog({
  open,
  onOpenChange,
  patientId,
  image,
  initialTeeth = [],
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  patientId: string;
  image?: PatientImage;
  initialTeeth?: number[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{image ? "Edit image details" : "Upload image"}</DialogTitle>
          <DialogDescription>{image ? "Only the details change, not the picture." : "X-rays and clinical photos."}</DialogDescription>
        </DialogHeader>
        {open && <Form key={image?.id ?? "new"} patientId={patientId} image={image} initialTeeth={initialTeeth} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
