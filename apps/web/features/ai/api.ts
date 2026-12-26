// features/ai/api.ts
import { api, apiRequest, ApiError } from "@/lib/api";
import * as mocks from "@/lib/mocks-ai";
import type { AiConversation, AiMessage } from "@/types/api";

const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export function listConversations(patientId: string): Promise<AiConversation[]> {
  if (USE_MOCKS) return mocks.mockListConversations(patientId);
  return api<AiConversation[] | { items: AiConversation[] }>(`/patients/${patientId}/ai/conversations`).then(
    (r) => (Array.isArray(r) ? r : r.items)
  );
}

export function createConversation(patientId: string, title?: string): Promise<AiConversation> {
  if (USE_MOCKS) return mocks.mockCreateConversation(patientId, title);
  return api<AiConversation>(`/patients/${patientId}/ai/conversations`, {
    method: "POST",
    body: JSON.stringify(title ? { title } : {}),
  });
}

// ASSUMPTION: the contract has no rename endpoint. This calls PATCH /ai/conversations/{id} {title}; to confirm with the backend.
export function renameConversation(id: string, title: string): Promise<AiConversation> {
  if (USE_MOCKS) return mocks.mockRenameConversation(id, title);
  return api<AiConversation>(`/ai/conversations/${id}`, { method: "PATCH", body: JSON.stringify({ title }) });
}

export function deleteConversation(id: string): Promise<void> {
  if (USE_MOCKS) return mocks.mockDeleteConversation(id);
  return api<void>(`/ai/conversations/${id}`, { method: "DELETE" });
}

export function listMessages(conversationId: string): Promise<AiMessage[]> {
  if (USE_MOCKS) return mocks.mockListMessages(conversationId);
  return api<AiMessage[] | { items: AiMessage[] }>(`/ai/conversations/${conversationId}/messages`).then(
    (r) => (Array.isArray(r) ? r : r.items)
  );
}

// ---------- asking (streaming) ----------
// ASSUMED SSE events (to confirm with the backend):
//   event: token   data: {"text":"..."}          one piece of the answer
//   event: done    data: <the stored AiMessage>  last event, carries sources
//   event: error   data: {"code":"AI_UNAVAILABLE","message":"..."}
// If the server answers with plain JSON instead (no SSE), that JSON is the full AiMessage.
export async function askQuestion(
  conversationId: string,
  content: string,
  onToken: (text: string) => void,
  signal?: AbortSignal
): Promise<AiMessage> {
  if (USE_MOCKS) return mocks.mockAsk(conversationId, content, onToken, signal);

  const res = await apiRequest(`/ai/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { Accept: "text/event-stream" },
    body: JSON.stringify({ content }),
    signal,
  });

  if (!(res.headers.get("content-type") ?? "").includes("text/event-stream") || !res.body) {
    const msg = (await res.json()) as AiMessage;
    onToken(msg.content);
    return msg;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let final: AiMessage | null = null;

  function handle(event: string, data: string) {
    let payload: unknown = data;
    try { payload = JSON.parse(data); } catch { /* plain text token */ }
    if (event === "error") {
      const p = (payload ?? {}) as { code?: string; message?: string; detail?: string };
      const code = p.code ?? "AI_UNAVAILABLE";
      throw new ApiError(code === "AI_UNAVAILABLE" ? 503 : 500, code, p.message ?? p.detail ?? "AI is temporarily unavailable");
    }
    if (event === "done" || event === "message") {
      final = payload as AiMessage;
    } else {
      const p = payload as { text?: string; delta?: string } | string;
      const text = typeof p === "string" ? p : (p.text ?? p.delta ?? "");
      if (text) onToken(text);
    }
  }

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    // A blank line ends one event.
    while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, "");
      let event = "token";
      const data: string[] = [];
      for (const line of raw.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).replace(/^ /, ""));
      }
      if (data.length) handle(event, data.join("\n"));
    }
  }
  if (!final) throw new ApiError(0, "STREAM_INTERRUPTED", "The answer was interrupted. Please try again.");
  return final;
}
