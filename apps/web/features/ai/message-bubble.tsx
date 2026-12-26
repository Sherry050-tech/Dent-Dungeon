// features/ai/message-bubble.tsx  (F23)
import { Bot } from "lucide-react";
import { cn } from "@/lib/utils";
import { SourceChips } from "./source-chips";
import type { AiSource } from "@/types/api";

export function MessageBubble({
  role,
  content,
  sources = [],
  patientId,
  streaming,
  note,
  time,
}: {
  role: "user" | "assistant";
  content: string;
  sources?: AiSource[];
  patientId: string;
  streaming?: boolean;
  note?: string; // for example "Stopped"
  time?: string;
}) {
  const mine = role === "user";
  return (
    <div className={cn("flex gap-2", mine ? "justify-end" : "justify-start")}>
      {!mine && (
        <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
          <Bot className="h-4 w-4" />
        </span>
      )}
      <div className={cn("max-w-[85%] sm:max-w-[75%]", mine && "items-end")}>
        <div
          className={cn(
            "whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
            mine ? "rounded-br-md bg-primary text-primary-foreground" : "rounded-bl-md border border-border bg-card"
          )}
        >
          {content || (streaming ? <span className="text-muted-foreground">Thinking…</span> : null)}
          {streaming && content && <span className="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-current align-middle" aria-hidden="true" />}
        </div>
        {!mine && <SourceChips patientId={patientId} sources={sources} />}
        {(note || time) && (
          <p className={cn("mt-1 text-[11px] text-muted-foreground", mine && "text-right")}>
            {[note, time].filter(Boolean).join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}
