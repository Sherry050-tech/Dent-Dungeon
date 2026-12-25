// features/files/image-viewer.tsx  (lightbox with details, previous/next, edit, download, delete)
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { formatDateOnly } from "@/lib/format";
import { deleteImage, fetchImageBlob } from "./api";
import { AuthImage } from "./auth-image";
import { ImageDialog } from "./image-dialog";
import { formatBytes, imageTypeLabel, saveBlob } from "./utils";
import type { PatientImage } from "@/types/api";

export function ImageViewer({
  patientId,
  images,
  index,
  onIndexChange,
  onClose,
}: {
  patientId: string;
  images: PatientImage[];
  index: number | null;
  onIndexChange: (i: number) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const image = index !== null ? images[index] : undefined;

  const del = useMutation({
    mutationFn: (id: string) => deleteImage(id),
    onSuccess: (_r, id) => {
      toast.success("Image deleted");
      queryClient.removeQueries({ queryKey: queryKeys.imageBlob(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.imagesAll(patientId) });
      setConfirmDelete(false);
      onClose();
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Could not delete the image");
      setConfirmDelete(false);
    },
  });

  async function download(img: PatientImage) {
    setDownloading(true);
    try {
      const blob = await fetchImageBlob(img.id);
      const ext = img.mime_type.split("/")[1]?.replace("svg+xml", "svg").replace("jpeg", "jpg") ?? "img";
      saveBlob(blob, `${imageTypeLabel(img.image_type).replace(/[^\w]+/g, "-")}-${img.taken_at ?? img.id.slice(0, 6)}.${ext}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not download the file");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      <Dialog open={image !== undefined} onOpenChange={(o) => { if (!o) { setConfirmDelete(false); onClose(); } }}>
        <DialogContent className="max-h-dvh gap-3 overflow-y-auto max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none sm:max-w-3xl">
          {image && index !== null && (
            <>
              <DialogHeader>
                <DialogTitle>{imageTypeLabel(image.image_type)}</DialogTitle>
                <DialogDescription>
                  {image.taken_at ? `Taken ${formatDateOnly(image.taken_at)}` : "Date not recorded"} · {formatBytes(image.size_bytes)} ·{" "}
                  {index + 1} of {images.length}
                </DialogDescription>
              </DialogHeader>

              <div className="relative">
                <AuthImage
                  key={image.id}
                  imageId={image.id}
                  alt={`${imageTypeLabel(image.image_type)}${image.tooth_numbers.length ? `, teeth ${image.tooth_numbers.join(", ")}` : ""}`}
                  fit="contain"
                  className="h-[50vh] w-full rounded-lg bg-slate-900"
                />
                {images.length > 1 && (
                  <>
                    <Button variant="secondary" size="icon" aria-label="Previous image" className="absolute left-2 top-1/2 -translate-y-1/2"
                      disabled={index === 0} onClick={() => onIndexChange(index - 1)}>
                      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                    </Button>
                    <Button variant="secondary" size="icon" aria-label="Next image" className="absolute right-2 top-1/2 -translate-y-1/2"
                      disabled={index === images.length - 1} onClick={() => onIndexChange(index + 1)}>
                      <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>

              <div className="space-y-2 text-sm">
                <p>
                  <span className="text-muted-foreground">Teeth: </span>
                  {image.tooth_numbers.length ? image.tooth_numbers.join(", ") : "none tagged"}
                </p>
                {image.notes && <p className="whitespace-pre-wrap">{image.notes}</p>}
                {image.uploaded_by && (
                  <p className="text-xs text-muted-foreground">Uploaded by {image.uploaded_by.first_name} {image.uploaded_by.last_name}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" disabled={downloading} onClick={() => download(image)}>
                  {downloading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />}
                  Download
                </Button>
                {can(user, "images.write") && (
                  <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                    <Pencil className="mr-1.5 h-4 w-4" aria-hidden="true" /> Edit details
                  </Button>
                )}
                {can(user, "files.delete") &&
                  (confirmDelete ? (
                    <span className="flex items-center gap-2 text-sm">
                      Delete this image for good?
                      <Button variant="destructive" size="sm" disabled={del.isPending} onClick={() => del.mutate(image.id)}>
                        {del.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" />}
                        Yes, delete
                      </Button>
                      <Button variant="ghost" size="sm" disabled={del.isPending} onClick={() => setConfirmDelete(false)}>No</Button>
                    </span>
                  ) : (
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmDelete(true)}>
                      <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" /> Delete
                    </Button>
                  ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {image && <ImageDialog open={editing} onOpenChange={setEditing} patientId={patientId} image={image} />}
    </>
  );
}
