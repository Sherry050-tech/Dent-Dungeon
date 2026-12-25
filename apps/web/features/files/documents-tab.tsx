// features/files/documents-tab.tsx
"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Pagination } from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { useClinicFormat } from "@/features/settings/hooks";
import { deleteDocument, downloadDocument, listDocuments } from "./api";
import { DocumentUploadDialog } from "./document-upload-dialog";
import { DOC_TYPES, docTypeLabel, formatBytes, saveBlob } from "./utils";
import type { DocumentType, PatientDocument } from "@/types/api";

const LIMIT = 10;
const ALL = "all";

export function DocumentsTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  const fmt = useClinicFormat();
  const queryClient = useQueryClient();
  const [type, setType] = useState(ALL);
  const [page, setPage] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [deleting, setDeleting] = useState<PatientDocument | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const filters = { type: type === ALL ? undefined : (type as DocumentType), page, limit: LIMIT };
  const q = useQuery({ queryKey: queryKeys.documents(patientId, filters), queryFn: () => listDocuments(patientId, filters) });

  const del = useMutation({
    mutationFn: (d: PatientDocument) => deleteDocument(d.id),
    onSuccess: () => {
      toast.success("Document deleted");
      void queryClient.invalidateQueries({ queryKey: queryKeys.documentsAll(patientId) });
      setDeleting(null);
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Could not delete the document");
      setDeleting(null);
    },
  });

  async function download(d: PatientDocument) {
    setDownloadingId(d.id);
    try {
      const { blob, filename } = await downloadDocument(d);
      saveBlob(blob, filename);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Could not download the file");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
          <SelectTrigger className="w-48" aria-label="Filter by type"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All types</SelectItem>
            {DOC_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button onClick={() => setUploadOpen(true)}><Upload className="mr-2 h-4 w-4" aria-hidden="true" /> Upload document</Button>
      </div>

      {q.isPending ? (
        <div className="space-y-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : q.isError ? (
        <ErrorState message={q.error.message} onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={type === ALL ? "No documents yet" : "No documents of this type"}
          description="Upload consent forms, prescriptions, lab reports and referrals."
          action={type === ALL ? <Button onClick={() => setUploadOpen(true)}>Upload document</Button> : undefined}
        />
      ) : (
        <div className="rounded-xl border border-border bg-card shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Type</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Size</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Uploaded</th>
                  <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.items.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{d.title}</p>
                      <p className="text-xs text-muted-foreground sm:hidden">{docTypeLabel(d.type)}</p>
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">{docTypeLabel(d.type)}</td>
                    <td className="hidden px-4 py-3 tabular-nums md:table-cell">{formatBytes(d.size_bytes)}</td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {fmt.date(d.created_at)}
                      {d.uploaded_by && <span className="block text-xs text-muted-foreground">{d.uploaded_by.first_name} {d.uploaded_by.last_name}</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" disabled={downloadingId === d.id} onClick={() => download(d)}>
                        {downloadingId === d.id ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="mr-1.5 h-4 w-4" aria-hidden="true" />}
                        Download
                      </Button>
                      {can(user, "files.delete") && (
                        <Button variant="ghost" size="icon" aria-label={`Delete ${d.title}`} className="text-destructive" onClick={() => setDeleting(d)}>
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4"><Pagination page={page} limit={LIMIT} total={q.data.total} onPageChange={setPage} /></div>
        </div>
      )}

      <DocumentUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} patientId={patientId} />

      <Dialog open={deleting !== null} onOpenChange={(o) => !o && !del.isPending && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {deleting?.title}?</DialogTitle>
            <DialogDescription>The file is removed for good and cannot be recovered.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={del.isPending} onClick={() => setDeleting(null)}>Keep it</Button>
            <Button variant="destructive" disabled={del.isPending} onClick={() => deleting && del.mutate(deleting)}>
              {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
