import "server-only";

import type { BackendModelResponse, MessageRecordData, SessionSummaryData } from "@/lib/api/advisor";
import type { ChatStatus } from "@/lib/types/ai-chat";
import { DemoError, invalid, notFound } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { type DemoDb, domainState } from "../../core/store";
import { daysAgo, isoNow, monthKey, newId, stableId } from "../../core/util";
import { BRANCH, BUSINESS_ID, USER } from "../../seed/core";
import { type Question, answerQuestion } from "./answers";
import { monthNameOnly, shiftMonth } from "./figures";

/** AI Advisor chat (ai-service `/ai/advisor/*`): sessions, their messages, the answer and its streamed form. */

export type AdvisorMessage = {
  message_id: string;
  user_prompt: string;
  status: ChatStatus;
  model_response: BackendModelResponse;
  created_at: string;
};

export type AdvisorSession = {
  session_id: string;
  title: string | null;
  business_id: string;
  branch_id: string | null;
  user_id: string;
  created_at: string;
  messages: AdvisorMessage[];
};

export type AdvisorState = { sessions: AdvisorSession[] };

const QUESTIONS_PER_HOUR = 30;
const recent = new WeakMap<AdvisorState, number[]>();

function seed(db: DemoDb): AdvisorState {
  const earlier = monthNameOnly(shiftMonth(monthKey(0), -2));
  const plan: { label: string; user: string; branch: string | null; role: string; title: string; days: number; questions: string[] }[] = [
    { label: "owner-profit", user: USER.owner, branch: null, role: "BUSINESS_OWNER", title: "Profit last month", days: 3, questions: ["How much profit did we make last month?", "What caused my expenses to increase?"] },
    { label: "owner-branches", user: USER.owner, branch: null, role: "BUSINESS_OWNER", title: `Best branch in ${earlier}`, days: 9, questions: [`Which branch earned the most in ${earlier}?`, `And which branch spent the most in ${earlier}?`] },
    { label: "owner-stock", user: USER.owner, branch: null, role: "BUSINESS_OWNER", title: "Low stock check", days: 16, questions: ["Which items are running low on stock?", "What's the weather like in Phnom Penh today?"] },
    { label: "kampot-expenses", user: USER.kampot, branch: BRANCH.kampot, role: "BRANCH_MANAGER", title: "Kampot expenses", days: 5, questions: ["What were my branch's top expenses last month?"] },
    { label: "kampot-cash", user: USER.kampot, branch: BRANCH.kampot, role: "BRANCH_MANAGER", title: "Cash position", days: 12, questions: ["What is my cash position?", "Which items sell best?"] },
  ];
  return {
    sessions: plan.map((p) => ({
      session_id: stableId(`advisor-session:${p.label}`),
      title: p.title,
      business_id: BUSINESS_ID,
      branch_id: p.branch,
      user_id: p.user,
      created_at: daysAgo(p.days, 9, 12),
      messages: p.questions.map((question, i) => {
        const answer = answerQuestion(db, { message: question, branchId: p.branch, role: p.role, language: "en" });
        return {
          message_id: stableId(`advisor-message:${p.label}:${i}`),
          user_prompt: question,
          status: answer.status,
          model_response: answer.model_response,
          created_at: daysAgo(p.days, 9, 12 + i * 3),
        };
      }),
    })),
  };
}

export const advisorState = (db: DemoDb) => domainState<AdvisorState>(db, "advisor", seed);

const lastAt = (s: AdvisorSession) => s.messages.at(-1)?.created_at ?? null;

const summary = (s: AdvisorSession): SessionSummaryData => ({
  session_id: s.session_id,
  title: s.title,
  created_at: s.created_at,
  business_id: s.business_id,
  branch_id: s.branch_id,
  user_id: s.user_id,
  last_message_at: lastAt(s),
});

const record = (s: AdvisorSession, m: AdvisorMessage): MessageRecordData => ({ ...m, session_id: s.session_id });

/** A session the signed-in user owns; others' sessions are "not found", as the service answers. */
function ownSession(ctx: Ctx, sessionId: string): AdvisorSession {
  const found = advisorState(ctx.db).sessions.find((s) => s.session_id === sessionId && s.user_id === ctx.user.user_id);
  if (!found) throw notFound("Conversation");
  return found;
}

function createSession(ctx: Ctx, title: string | null, branchId: string | null): AdvisorSession {
  const session: AdvisorSession = {
    session_id: newId(),
    title: title?.trim() ? title.trim().slice(0, 100) : null,
    business_id: ctx.user.business_id,
    branch_id: ctx.branchScope(branchId),
    user_id: ctx.user.user_id,
    created_at: isoNow(),
    messages: [],
  };
  advisorState(ctx.db).sessions.unshift(session);
  return session;
}

type ChatBody = { session_id?: string | null; branch_id?: string | null; message?: string; language?: "en" | "km"; replaces_message_id?: string | null };

/** Works out the answer and saves the turn; shared by the plain and the streamed chat. */
function ask(ctx: Ctx): { session: AdvisorSession; message: AdvisorMessage } {
  const body = (ctx.body ?? {}) as ChatBody;
  const text = typeof body.message === "string" ? body.message.trim() : "";
  if (!text) throw invalid("The question is missing.", { message: "Type a question." });
  if (text.length > 1000) throw invalid("Questions can be up to 1,000 characters.", { message: "Too long." });

  const state = advisorState(ctx.db);
  const times = (recent.get(state) ?? []).filter((t) => t > Date.now() - 3_600_000);
  if (times.length >= QUESTIONS_PER_HOUR) throw new DemoError(429, "RATE_LIMIT_EXCEEDED", "You've reached the limit of 30 questions this hour. Try again later.");
  times.push(Date.now());
  recent.set(state, times);

  const session = body.session_id ? ownSession(ctx, body.session_id) : createSession(ctx, null, body.branch_id ?? null);
  const branchId = ctx.branchScope(body.branch_id ?? session.branch_id);
  if (body.replaces_message_id) {
    const at = session.messages.findIndex((m) => m.message_id === body.replaces_message_id);
    if (at >= 0) session.messages.splice(at);
  }
  const question: Question = { message: text, branchId, language: body.language, role: ctx.user.role_name };
  const answer = answerQuestion(ctx.db, question);
  const message: AdvisorMessage = { message_id: newId(), user_prompt: text, status: answer.status, model_response: answer.model_response, created_at: isoNow() };
  session.messages.push(message);
  if (!session.title) session.title = text.slice(0, 100);
  return { session, message };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The answer as server-sent events, written out word by word so it types in the chat. */
function streamTurn(session: AdvisorSession, message: AdvisorMessage): Response {
  const encoder = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (name: string, data: unknown) => {
        if (!cancelled) controller.enqueue(encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
      };
      try {
        send("status", { stage: "planning", message: "Reading your records…" });
        await sleep(350);
        if (message.model_response.sql_executed) {
          send("status", { stage: "querying", message: "Adding up the figures…" });
          await sleep(450);
        }
        const chart = message.model_response.chart_config;
        if (chart && chart.type !== "none") send("visual", { type: chart.type });
        send("status", { stage: "writing", message: "Writing the answer…" });
        const pieces = message.model_response.narrative.match(/\S+\s*|\s+/g) ?? [];
        for (const piece of pieces) {
          if (cancelled) return;
          send("delta", { text: piece });
          await sleep(20 + Math.floor(Math.random() * 20));
        }
        send("done", { session_id: session.session_id, message_id: message.message_id, status: message.status, model_response: message.model_response });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" } });
}

const BLOCKED_SQL = /\b(insert|update|delete|drop|alter|truncate|grant|revoke|create)\b/i;

export function registerAdvisor(r: Router) {
  r.post("/ai/advisor/chat", (ctx) => {
    const { session, message } = ask(ctx);
    return { session_id: session.session_id, message_id: message.message_id, status: message.status, model_response: message.model_response };
  });

  r.post("/ai/advisor/chat/stream", (ctx) => {
    const { session, message } = ask(ctx);
    return streamTurn(session, message);
  });

  r.post("/ai/advisor/guardrails/check", ({ body }) => {
    const sqlQuery = String((body as { sql_query?: string } | undefined)?.sql_query ?? "");
    const issues: string[] = [];
    if (BLOCKED_SQL.test(sqlQuery)) issues.push("Only read-only SELECT queries are allowed.");
    if (!/business_id\s*=/.test(sqlQuery)) issues.push("The query must be limited to your business.");
    return { is_safe: issues.length === 0, issues, sanitized_sql: issues.length === 0 ? sqlQuery : null };
  });

  r.post("/ai/advisor/sessions", (ctx) => {
    const body = (ctx.body ?? {}) as { title?: string | null; branch_id?: string | null };
    const session = createSession(ctx, body.title ?? null, body.branch_id ?? null);
    return { session_id: session.session_id, title: session.title, created_at: session.created_at };
  });

  // GET /ai/advisor/sessions/{business_id}: the signed-in user's own conversations, newest first
  r.get("/ai/advisor/sessions/:businessId", (ctx) => {
    const limit = Math.max(1, Math.min(200, Number(ctx.query.get("limit") ?? 50) || 50));
    const offset = Math.max(0, Number(ctx.query.get("offset") ?? 0) || 0);
    const rows = advisorState(ctx.db)
      .sessions.filter((s) => s.business_id === ctx.params.businessId && s.user_id === ctx.user.user_id)
      .sort((a, b) => (lastAt(b) ?? b.created_at).localeCompare(lastAt(a) ?? a.created_at));
    return { sessions: rows.slice(offset, offset + limit).map(summary), limit, offset };
  });

  r.get("/ai/advisor/sessions/:sessionId/messages", (ctx) => {
    const session = ownSession(ctx, ctx.params.sessionId);
    return { session_id: session.session_id, messages: session.messages.map((m) => record(session, m)) };
  });

  r.patch("/ai/advisor/sessions/:sessionId", (ctx) => {
    const session = ownSession(ctx, ctx.params.sessionId);
    const title = String((ctx.body as { title?: string } | undefined)?.title ?? "").trim();
    if (!title) throw invalid("The title can't be blank.", { title: "Enter a title." });
    if (title.length > 100) throw invalid("The title can be up to 100 characters.", { title: "Too long." });
    session.title = title;
    return summary(session);
  });

  r.delete("/ai/advisor/sessions/:sessionId", (ctx) => {
    const session = ownSession(ctx, ctx.params.sessionId);
    const state = advisorState(ctx.db);
    state.sessions = state.sessions.filter((s) => s !== session);
    return null;
  });
}
