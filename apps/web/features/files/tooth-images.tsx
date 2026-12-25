// features/files/tooth-images.tsx  (thumbnails of the images tagged to one tooth, shown in the tooth side panel)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { listImages } from "./api";
import { AuthImage } from "./auth-image";
import { ImageDialog } from "./image-dialog";
import { ImageViewer } from "./image-viewer";
import { imageTypeLabel } from "./utils";

export function ToothImages({ patientId, tooth }: { patientId: string; tooth: number }) {
  const { user } = useAuth();
  const [viewing, setViewing] = useState<number | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const filters = { tooth_number: tooth, page: 1, limit: 12 };
  const q = useQuery({ queryKey: queryKeys.images(patientId, filters), queryFn: () => listImages(patientId, filters) });
  const items = q.data?.items ?? [];

  return (
    <section aria-label="Images for this tooth">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Images</h3>
        {can(user, "images.write") && (
          <Button variant="ghost" size="sm" onClick={() => setUploadOpen(true)}>
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" /> Add image
          </Button>
        )}
      </div>
      {q.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : q.isError ? (
        <p className="text-sm text-destructive">{q.error.message}</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No images tagged to this tooth.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2">
          {items.map((img, i) => (
            <li key={img.id}>
              <button type="button" onClick={() => setViewing(i)} aria-label={`Open ${imageTypeLabel(img.image_type)}`}
                className="block w-full overflow-hidden rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <AuthImage imageId={img.id} alt={imageTypeLabel(img.image_type)} className="aspect-square w-full" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <ImageDialog open={uploadOpen} onOpenChange={setUploadOpen} patientId={patientId} initialTeeth={[tooth]} />
      <ImageViewer patientId={patientId} images={items} index={viewing} onIndexChange={setViewing} onClose={() => setViewing(null)} />
    </section>
  );
}
