// features/ai/ai-tab.tsx  (F22: the "AI assistant" tab on the patient profile)
"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bot, Lock } from "lucide-react";
import { ApiError } from "@/lib/api";
import { can } from "@/lib/permissions";
import { queryKeys } from "@/lib/query-keys";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth/auth-provider";
import { listConversations } from "./api";
import { ChatPanel } from "./chat-panel";
import { ConversationList } from "./conversation-list";

const Locked = () => (
  <EmptyState
    icon={Lock}
    title="The AI assistant is not available for your role"
    description="Only admins and doctors can use it. Ask an admin if you need access."
  />
);

export function AiTab({ patientId }: { patientId: string }) {
  const { user } = useAuth();
  if (!can(user, "ai.use")) return <Locked />; // receptionists
  return <AiTabInner patientId={patientId} canDelete={can(user, "ai.delete")} />;
}

function AiTabInner({ patientId, canDelete }: { patientId: string; canDelete: boolean }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: queryKeys.aiConversations(patientId),
    queryFn: () => listConversations(patientId),
    retry: (count, err) => !(err instanceof ApiError && (err.status === 403 || err.status === 404)) && count < 2,
  });

  const items = q.data ?? [];
  const active = items.find((c) => c.id === activeId) ?? null;

  // A conversation that disappeared (deleted elsewhere) must not stay selected.
  useEffect(() => {
    if (activeId && q.data && !q.data.some((c) => c.id === activeId)) setActiveId(null);
  }, [q.data, activeId]);

  if (q.isPending) return <Skeleton className="h-96 w-full" />;
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 403) return <Locked />;
    return <ErrorState message={q.error.message} onRetry={() => q.refetch()} />;
  }

  return (
    <div className="grid h-[calc(100vh-17rem)] min-h-[28rem] overflow-hidden rounded-xl border border-border bg-card shadow-sm md:grid-cols-[18rem_1fr]">
      {/* On a phone only one pane shows at a time: the list, or the open conversation. */}
      <div className={`min-h-0 border-border md:block md:border-r ${active ? "hidden" : "block"}`}>
        <ConversationList patientId={patientId} items={items} activeId={activeId} onSelect={setActiveId} canDelete={canDelete} />
      </div>
      <div className={`min-h-0 md:block ${active ? "block" : "hidden"}`}>
        {active ? (
          <ChatPanel key={active.id} conversation={active} patientId={patientId} onBack={() => setActiveId(null)} />
        ) : (
          <div className="flex h-full items-center justify-center p-6">
            <EmptyState
              icon={Bot}
              title={items.length === 0 ? "Start a conversation about this patient" : "Select a conversation"}
              description={
                items.length === 0
                  ? "Choose New conversation, then ask about the chart, treatments or documents."
                  : "Pick one from the list, or start a new one."
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}
