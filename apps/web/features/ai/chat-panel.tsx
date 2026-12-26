// features/ai/chat-panel.tsx  (F23: streaming chat, F25: states)
"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bot, Send, Square, TriangleAlert } from "lucide-react";
import { ApiError } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useClinicFormat } from "@/features/settings/hooks";
import { askQuestion, listMessages } from "./api";
import { MessageBubble } from "./message-bubble";
import type { AiConversation } from "@/types/api";

export const DISCLAIMER = "AI suggestions must be reviewed by a qualified dentist.";
const MAX_LEN = 2000;

type Pending = { question: string; answer: string; status: "streaming" | "stopped" | "error"; error?: string };

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === "AI_UNAVAILABLE" || e.status === 503) return "AI is temporarily unavailable. Please try again in a moment.";
    if (e.status === 429) return "You are sending questions too quickly. Wait a moment and try again.";
    if (e.status === 403) return "You do not have access to the AI assistant.";
    return e.message;
  }
  return "Something went wrong. Please try again.";
}

// Give this component key={conversation.id} so its state resets when the conversation changes.
export function ChatPanel({
  conversation,
  patientId,
  onBack,
}: {
  conversation: AiConversation;
  patientId: string;
  onBack: () => void;
}) {
  const fmt = useClinicFormat();
  const qc = useQueryClient();
  const messages = useQuery({
    queryKey: queryKeys.aiMessages(conversation.id),
    queryFn: () => listMessages(conversation.id),
  });
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  // Stop an answer that is still streaming if the person leaves.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Keep the newest text in view, unless the person scrolled up to read.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.data, pending?.answer, pending?.status]);

  async function send(text: string) {
    const question = text.trim();
    if (!question || pending?.status === "streaming") return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    stick.current = true;
    setDraft("");
    setPending({ question, answer: "", status: "streaming" });
    try {
      await askQuestion(conversation.id, question, (t) => setPending((p) => (p ? { ...p, answer: p.answer + t } : p)), ctrl.signal);
      // The stored answer (with its sources) replaces the temporary bubbles.
      await qc.invalidateQueries({ queryKey: queryKeys.aiMessages(conversation.id) });
      void qc.invalidateQueries({ queryKey: queryKeys.aiConversations(patientId) });
      setPending(null);
    } catch (e) {
      if (ctrl.signal.aborted) {
        setPending((p) => (p ? { ...p, status: "stopped" } : p));
      } else {
        setPending((p) => (p ? { ...p, status: "error", error: errorText(e) } : p));
      }
    }
  }

  const history = messages.data ?? [];
  const busy = pending?.status === "streaming";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
        <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={onBack} aria-label="Back to conversations">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{conversation.title?.trim() || "New conversation"}</h2>
      </div>

      <div role="note" className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{DISCLAIMER} Answers use only this patient&apos;s records.</span>
      </div>

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4"
      >
        {messages.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="ml-auto h-10 w-1/2" />
          </div>
        ) : messages.isError ? (
          <ErrorState message={messages.error.message} onRetry={() => messages.refetch()} />
        ) : history.length === 0 && !pending ? (
          <EmptyState
            icon={Bot}
            title="Start a conversation about this patient"
            description="Ask about the dental chart, treatments or uploaded documents. For example: What was done on tooth 36?"
          />
        ) : (
          <>
            {history.filter((m) => m.role !== "system").map((m) => (
              <MessageBubble
                key={m.id}
                role={m.role === "user" ? "user" : "assistant"}
                content={m.content}
                sources={m.sources}
                patientId={patientId}
                time={fmt.dateTime(m.created_at)}
              />
            ))}
            {pending && (
              <>
                <MessageBubble role="user" content={pending.question} patientId={patientId} />
                {pending.status !== "error" && (
                  <MessageBubble
                    role="assistant"
                    content={pending.answer}
                    patientId={patientId}
                    streaming={pending.status === "streaming"}
                    note={pending.status === "stopped" ? "Stopped" : undefined}
                  />
                )}
                {pending.status === "error" && (
                  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                    <span className="flex-1">{pending.error}</span>
                    <Button size="sm" variant="outline" onClick={() => void send(pending.question)}>Try again</Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <form
        className="flex items-end gap-2 border-t border-border p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <label htmlFor="ai-question" className="sr-only">Ask a question about this patient</label>
        <Textarea
          id="ai-question"
          value={draft}
          maxLength={MAX_LEN}
          rows={2}
          disabled={busy}
          placeholder="Ask about this patient's chart, treatments or documents…"
          className="min-h-0 resize-none"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends, Shift+Enter adds a new line.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        {busy ? (
          <Button type="button" variant="outline" onClick={() => abortRef.current?.abort()} aria-label="Stop generating">
            <Square className="mr-2 h-4 w-4" aria-hidden="true" />Stop
          </Button>
        ) : (
          <Button type="submit" disabled={!draft.trim()} aria-label="Send question">
            <Send className="mr-2 h-4 w-4" aria-hidden="true" />Send
          </Button>
        )}
      </form>
    </div>
  );
}
