// features/files/images-tab.tsx  (gallery, filter by type and tooth)
"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ImageIcon, Upload } from "lucide-react";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { ADULT_QUADRANTS } from "@/features/treatments/tooth";
import { formatDateOnly } from "@/lib/format";
import { listImages } from "./api";
import { AuthImage } from "./auth-image";
import { ImageDialog } from "./image-dialog";
import { ImageViewer } from "./image-viewer";
import { IMAGE_TYPES, imageTypeLabel } from "./utils";
import type { ImageType } from "@/types/api";

const LIMIT = 12;
const ALL = "all";
const ALL_TEETH = [
  ...ADULT_QUADRANTS.upperRight.teeth, ...ADULT_QUADRANTS.upperLeft.teeth,
  ...ADULT_QUADRANTS.lowerRight.teeth, ...ADULT_QUADRANTS.lowerLeft.teeth,
].sort((a, b) => a - b);

export function ImagesTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const [type, setType] = useState(ALL);
  const [tooth, setTooth] = useState(ALL);
  const [page, setPage] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);

  const filters = {
    image_type: type === ALL ? undefined : (type as ImageType),
    tooth_number: tooth === ALL ? undefined : Number(tooth),
    page,
    limit: LIMIT,
  };
  const q = useQuery({ queryKey: queryKeys.images(patientId, filters), queryFn: () => listImages(patientId, filters) });
  const canUpload = can(user, "images.write");

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
            <SelectTrigger className="w-48" aria-label="Filter by image type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All image types</SelectItem>
              {IMAGE_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={tooth} onValueChange={(v) => { setTooth(v); setPage(1); }}>
            <SelectTrigger className="w-36" aria-label="Filter by tooth"><SelectValue /></SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value={ALL}>All teeth</SelectItem>
              {ALL_TEETH.map((n) => <SelectItem key={n} value={String(n)}>Tooth {n}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {canUpload && <Button onClick={() => setUploadOpen(true)}><Upload className="mr-2 h-4 w-4" aria-hidden="true" /> Upload image</Button>}
      </div>

      {q.isPending ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="aspect-[4/3] w-full" />)}
        </div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title={type === ALL && tooth === ALL ? "No images yet" : "No images match"}
          description={canUpload ? "Upload X-rays and photos, and tag them to teeth." : "X-rays and photos added by the doctor will appear here."}
          action={canUpload && type === ALL && tooth === ALL ? <Button onClick={() => setUploadOpen(true)}>Upload image</Button> : undefined}
        />
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {q.data.items.map((img, i) => (
              <li key={img.id}>
                <button
                  type="button"
                  onClick={() => setViewing(i)}
                  className="group block w-full overflow-hidden rounded-lg border border-border bg-card text-left shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <AuthImage imageId={img.id} alt={imageTypeLabel(img.image_type)} className="aspect-[4/3] w-full transition-opacity group-hover:opacity-90" />
                  <span className="block p-2">
                    <span className="block truncate text-xs font-medium">{imageTypeLabel(img.image_type)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {img.tooth_numbers.length ? `Teeth ${img.tooth_numbers.join(", ")}` : "No tooth tagged"}
                      {img.taken_at ? ` · ${formatDateOnly(img.taken_at)}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} />
        </>
      )}

      <ImageDialog open={uploadOpen} onOpenChange={setUploadOpen} patientId={patientId} initialTeeth={tooth === ALL ? [] : [Number(tooth)]} />
      <ImageViewer patientId={patientId} images={q.data?.items ?? []} index={viewing} onIndexChange={setViewing} onClose={() => setViewing(null)} />
    </div>
  );
}
