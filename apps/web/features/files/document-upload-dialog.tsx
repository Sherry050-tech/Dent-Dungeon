// features/files/document-upload-dialog.tsx
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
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
import { uploadDocument } from "./api";
import { Dropzone } from "./dropzone";
import { DOC_TYPES, fileErrorMessage } from "./utils";
import type { DocumentType } from "@/types/api";

function Form({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [titleTouched, setTitleTouched] = useState(false);
  const [type, setType] = useState<DocumentType>("other");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);

  const upload = useMutation({
    mutationFn: () => uploadDocument(patientId, { file: file!, type, title: title.trim() }),
    onSuccess: () => {
      toast.success("Document uploaded");
      void queryClient.invalidateQueries({ queryKey: queryKeys.documentsAll(patientId) });
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        if (err.code === "FILE_TOO_LARGE" || err.code === "UNSUPPORTED_FILE_TYPE") {
          return setFileError(fileErrorMessage(err.code, err.message, "document"));
        }
        if (Object.keys(err.fields).length) return setErrors(err.fields);
        return setBanner(err.status === 0 || err.status < 500 ? err.message : "Something went wrong. Please try again.");
      }
      setBanner("Something went wrong. Please try again.");
    },
  });

  function chooseFile(f: File | null) {
    setFile(f);
    if (f && !titleTouched) setTitle(f.name.replace(/\.[^.]+$/, ""));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setBanner(null);
    const next: Record<string, string> = {};
    if (!title.trim()) next.title = "Enter a title";
    if (title.length > 200) next.title = "Title must be 200 characters or fewer";
    setErrors(next);
    if (!file) return setFileError("Choose a file to upload");
    if (Object.keys(next).length) return;
    upload.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {banner && <FormBanner message={banner} />}
      <Dropzone kind="document" file={file} onFile={chooseFile} error={fileError} onError={setFileError} disabled={upload.isPending} />
      <div className="space-y-1.5">
        <Label htmlFor="d-title">Title</Label>
        <Input id="d-title" value={title} onChange={(e) => { setTitle(e.target.value); setTitleTouched(true); }} aria-invalid={!!errors.title} />
        <FieldError message={errors.title} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="d-type">Type</Label>
        <Select value={type} onValueChange={(v) => setType(v as DocumentType)}>
          <SelectTrigger id="d-type" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{DOC_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
        </Select>
        <FieldError message={errors.type} />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={upload.isPending}>Cancel</Button>
        <Button type="submit" disabled={upload.isPending}>
          {upload.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          Upload
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DocumentUploadDialog({ open, onOpenChange, patientId }: { open: boolean; onOpenChange: (o: boolean) => void; patientId: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload document</DialogTitle>
          <DialogDescription>Consent forms, prescriptions, lab reports and similar.</DialogDescription>
        </DialogHeader>
        {open && <Form patientId={patientId} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
