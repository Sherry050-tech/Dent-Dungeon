// lib/mocks-ai.ts
// Fake AI assistant (Part 4). It answers only from the SAME patient's records in the same clinic,
// like the real retrieval must: other patients and other clinics never appear.
// Test helpers: ask a question containing "outage" to get 503 AI_UNAVAILABLE.
import { ApiError } from "./api";
import { current, delay } from "./mocks";
import { mockListDocuments } from "./mocks-files";
import { mockListTreatments } from "./mocks-treatments";
import { mockChartHistory, mockListCases } from "./mocks-chart";
import { patientsOf } from "./mocks-patients";
import type { AiConversation, AiMessage, AiSource } from "@/types/api";

type Conv = AiConversation & { clinic_id: string; user_id: string };
const convs = new Map<string, Conv[]>(); // clinic -> conversations
const msgs = new Map<string, AiMessage[]>(); // conversation id -> messages
const DEFAULT_TITLE = "New conversation";

const convsOf = (clinicId: string) => {
  if (!convs.has(clinicId)) convs.set(clinicId, []);
  return convs.get(clinicId)!;
};

function requireAi(me: { role: string; is_practitioner: boolean }) {
  if (!(me.role === "admin" || me.role === "doctor" || me.is_practitioner)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to use the AI assistant");
  }
}
function checkPatient(clinicId: string, patientId: string) {
  if (!patientsOf(clinicId).some((p) => p.id === patientId && !p.deleted_at)) {
    throw new ApiError(404, "NOT_FOUND", "Patient not found");
  }
}
function findConv(clinicId: string, id: string): Conv {
  const c = convsOf(clinicId).find((x) => x.id === id);
  if (!c) throw new ApiError(404, "NOT_FOUND", "Conversation not found"); // also covers other clinics
  return c;
}
const out = ({ clinic_id: _c, user_id: _u, ...rest }: Conv): AiConversation => rest;
const newestFirst = (a: AiConversation, b: AiConversation) => b.updated_at.localeCompare(a.updated_at);

// ---------- conversations ----------
export async function mockListConversations(patientId: string): Promise<AiConversation[]> {
  await delay();
  const me = current();
  requireAi(me);
  checkPatient(me.clinic_id, patientId);
  return convsOf(me.clinic_id).filter((c) => c.patient_id === patientId).map(out).sort(newestFirst);
}

export async function mockCreateConversation(patientId: string, title?: string): Promise<AiConversation> {
  await delay();
  const me = current();
  requireAi(me);
  checkPatient(me.clinic_id, patientId);
  const now = new Date().toISOString();
  const c: Conv = {
    id: crypto.randomUUID(), clinic_id: me.clinic_id, user_id: me.id, patient_id: patientId,
    title: title?.trim() || DEFAULT_TITLE, created_at: now, updated_at: now,
  };
  convsOf(me.clinic_id).push(c);
  msgs.set(c.id, []);
  return out(c);
}

export async function mockRenameConversation(id: string, title: string): Promise<AiConversation> {
  await delay();
  const me = current();
  requireAi(me);
  const c = findConv(me.clinic_id, id);
  c.title = title.trim() || DEFAULT_TITLE;
  return out(c);
}

export async function mockDeleteConversation(id: string): Promise<void> {
  await delay();
  const me = current();
  if (me.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Only an admin can delete conversations");
  findConv(me.clinic_id, id);
  convs.set(me.clinic_id, convsOf(me.clinic_id).filter((c) => c.id !== id));
  msgs.delete(id);
}

export async function mockListMessages(conversationId: string): Promise<AiMessage[]> {
  await delay();
  const me = current();
  requireAi(me);
  findConv(me.clinic_id, conversationId);
  return [...(msgs.get(conversationId) ?? [])];
}

// ---------- answering ----------
type Ctx = { text: string; source: AiSource; at: string };

async function contextFor(patientId: string): Promise<Ctx[]> {
  const [docs, treatments, chart, cases] = await Promise.all([
    mockListDocuments(patientId, { limit: 100 }),
    mockListTreatments(patientId),
    mockChartHistory(patientId),
    mockListCases(patientId),
  ]);
  const ctx: Ctx[] = [];
  for (const d of docs.items) {
    ctx.push({
      text: `${d.title} (${d.type.replace("_", " ")}) is on file.`,
      source: { kind: "document", id: d.id, label: `${d.title}, p.1`, page: 1 },
      at: d.created_at,
    });
  }
  for (const t of treatments) {
    ctx.push({
      text: `${t.catalog.name}${t.tooth_number ? ` on tooth ${t.tooth_number}` : ""} is ${t.status.replace("_", " ")}.`,
      source: { kind: "treatment", id: t.id, label: `${t.catalog.name}${t.tooth_number ? `, tooth ${t.tooth_number}` : ""}`, tooth_number: t.tooth_number },
      at: t.performed_at ?? t.created_at,
    });
  }
  for (const e of chart) {
    ctx.push({
      text: `Tooth ${e.tooth_number}${e.surface ? ` (${e.surface})` : ""} was recorded as ${e.condition.replace("_", " ")}${e.notes ? `: ${e.notes}` : ""}.`,
      source: { kind: "chart_entry", id: e.id, label: `Tooth ${e.tooth_number} finding, ${e.recorded_at.slice(0, 10)}`, tooth_number: e.tooth_number, case_id: e.tooth_case_id },
      at: e.recorded_at,
    });
  }
  for (const c of cases) {
    ctx.push({
      text: `Case "${c.title}" on tooth ${c.tooth_number} is ${c.status.replace("_", " ")}.${c.treatment_plan ? ` Plan: ${c.treatment_plan}` : ""}`,
      source: { kind: "tooth_case", id: c.id, label: `Case: ${c.title}`, tooth_number: c.tooth_number, case_id: c.id },
      at: c.updated_at,
    });
  }
  return ctx;
}

function pick(question: string, ctx: Ctx[]): Ctx[] {
  const q = question.toLowerCase();
  const teeth = q.match(/\b[1-8][1-8]\b/g) ?? [];
  const words = q.split(/[^a-z]+/).filter((w) => w.length > 3);
  const scored = ctx
    .map((c) => {
      const hay = c.text.toLowerCase();
      let s = 0;
      for (const t of teeth) if (hay.includes(`tooth ${t}`)) s += 3;
      for (const w of words) if (hay.includes(w)) s += 1;
      return { c, s };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.c.at.localeCompare(a.c.at));
  return scored.slice(0, 6).map((x) => x.c);
}

export async function mockAsk(
  conversationId: string,
  content: string,
  onToken: (text: string) => void,
  signal?: AbortSignal
): Promise<AiMessage> {
  await delay();
  const me = current();
  requireAi(me);
  const conv = findConv(me.clinic_id, conversationId);
  if (!content.trim()) throw new ApiError(422, "VALIDATION_ERROR", "Type a question first", { content: "Required" });
  if (/outage/i.test(content)) throw new ApiError(503, "AI_UNAVAILABLE", "AI is temporarily unavailable");

  const list = msgs.get(conversationId) ?? [];
  const userMsg: AiMessage = {
    id: crypto.randomUUID(), conversation_id: conversationId, role: "user", content: content.trim(),
    sources: [], created_at: new Date().toISOString(),
  };
  list.push(userMsg);
  msgs.set(conversationId, list);
  if (conv.title === DEFAULT_TITLE) conv.title = content.trim().slice(0, 50);

  const hits = pick(content, await contextFor(conv.patient_id));
  const answer = hits.length
    ? `From this patient's records:\n\n${hits.map((h) => `- ${h.text}`).join("\n")}\n\nThis is a summary of what is on file, not a diagnosis.`
    : "I could not find that in this patient's records. Try asking about a tooth number, a treatment, or a document that has been uploaded.";

  // Stream word by word so the UI can be tested for streaming and for stop.
  let sent = "";
  for (const part of answer.split(/(\s+)/)) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    sent += part;
    onToken(part);
    await new Promise((r) => setTimeout(r, 25));
  }
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const seen = new Set<string>();
  const sources = hits.map((h) => h.source).filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
  const reply: AiMessage = {
    id: crypto.randomUUID(), conversation_id: conversationId, role: "assistant", content: sent,
    sources, created_at: new Date().toISOString(),
  };
  list.push(reply);
  conv.updated_at = reply.created_at;
  return reply;
}
