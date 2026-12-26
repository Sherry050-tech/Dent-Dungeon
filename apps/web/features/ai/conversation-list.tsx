// features/ai/conversation-list.tsx  (F22 list, F26 new / rename / delete)
"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useClinicFormat } from "@/features/settings/hooks";
import { createConversation, deleteConversation, renameConversation } from "./api";
import type { AiConversation } from "@/types/api";

const titleOf = (c: AiConversation) => c.title?.trim() || "New conversation";

export function ConversationList({
  patientId,
  items,
  activeId,
  onSelect,
  canDelete,
}: {
  patientId: string;
  items: AiConversation[];
  activeId: string | null;
  onSelect: (id: string | null) => void;
  canDelete: boolean;
}) {
  const fmt = useClinicFormat();
  const qc = useQueryClient();
  const [renaming, setRenaming] = useState<AiConversation | null>(null);
  const [deleting, setDeleting] = useState<AiConversation | null>(null);

  const create = useMutation({
    mutationFn: () => createConversation(patientId),
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: queryKeys.aiConversations(patientId) });
      onSelect(c.id);
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not start a conversation"),
  });

  // Most recent activity first.
  const sorted = [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border p-3">
        <Button className="w-full" onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <MessageSquarePlus className="mr-2 h-4 w-4" aria-hidden="true" />}
          New conversation
        </Button>
      </div>
      {sorted.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">No conversations yet.</p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto" aria-label="Conversations">
          {sorted.map((c) => (
            <li key={c.id} className={cn("group flex items-center gap-1 pr-2", c.id === activeId ? "bg-primary/10" : "hover:bg-muted/50")}>
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                aria-current={c.id === activeId ? "true" : undefined}
                className="min-w-0 flex-1 px-3 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="block truncate text-sm font-medium">{titleOf(c)}</span>
                <span className="block text-xs text-muted-foreground">{fmt.dateTime(c.updated_at)}</span>
              </button>
              <div className="flex shrink-0 gap-0.5 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Rename ${titleOf(c)}`} onClick={() => setRenaming(c)}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                {canDelete && (
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Delete ${titleOf(c)}`} onClick={() => setDeleting(c)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {renaming && <RenameDialog key={renaming.id} conversation={renaming} patientId={patientId} onClose={() => setRenaming(null)} />}
      {deleting && (
        <DeleteDialog
          conversation={deleting}
          patientId={patientId}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            if (deleting.id === activeId) onSelect(null);
          }}
        />
      )}
    </div>
  );
}

function RenameDialog({ conversation, patientId, onClose }: { conversation: AiConversation; patientId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(conversation.title ?? "");
  const save = useMutation({
    mutationFn: () => renameConversation(conversation.id, title),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.aiConversations(patientId) });
      toast.success("Conversation renamed");
      onClose();
    },
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Could not rename the conversation"),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) save.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
            <DialogDescription>Give it a name you will recognise later.</DialogDescription>
          </DialogHeader>
          <div className="my-4 space-y-2">
            <Label htmlFor="ai-title">Title</Label>
            <Input id="ai-title" value={title} maxLength={80} autoFocus onChange={(e) => setTitle(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={save.isPending || !title.trim()}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  conversation,
  patientId,
  onClose,
  onDeleted,
}: {
  conversation: AiConversation;
  patientId: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: () => deleteConversation(conversation.id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.aiConversations(patientId) });
      toast.success("Conversation deleted");
      onDeleted();
      onClose();
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Could not delete the conversation");
      onClose();
    },
  });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this conversation?</DialogTitle>
          <DialogDescription>
            "{titleOf(conversation)}" and all its messages will be permanently deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={() => del.mutate()} disabled={del.isPending}>
            {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
