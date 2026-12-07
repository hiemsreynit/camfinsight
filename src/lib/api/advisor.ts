import "server-only";

import { api } from "./client";
import type {
  AnswerFormat,
  AnswerNote,
  ChartSpec,
  ChatMessage,
  ChatSession,
  ChatStatus,
  Highlight,
  ModelResponse,
  Reference,
  ReferenceType,
  ResultTable,
} from "@/lib/types/ai-chat";

export type AdvisorLanguage = "km" | "en";

export type BackendChartConfig = {
  type: "none" | "bar" | "line" | "donut";
  x: string | null;
  y: string[];
};

export type BackendTableData = {
  columns: string[];
  rows: (string | number | boolean | null)[][];
};

export type BackendModelResponse = {
  narrative: string;
  table_data?: BackendTableData | null;
  chart_config?: BackendChartConfig | null;
  sql_executed?: string | null;
  citations?: string[];
  language?: AdvisorLanguage;
  row_count?: number;
  truncated?: boolean;
  error?: string | null;
  disclaimer?: string;
  /** Headline figures, e.g. "Expenses · 1–18 Nov 2026" with its change on last month */
  highlights?: BackendHighlight[];
  /** What the figures mean and a next step */
  insight?: string | null;
  follow_up_suggestions?: string[];
};

export type BackendHighlight = {
  label: string;
  value: number;
  currency?: "USD" | "KHR";
  change_pct?: number | null;
  against?: string | null;
  rise_is_bad?: boolean;
};

export type ChatRequestBody = {
  session_id?: string | null;
  business_id: string;
  branch_id?: string | null;
  user_id: string;
  message: string;
  language?: AdvisorLanguage;
};

export type ChatResponseData = {
  session_id: string;
  message_id: string;
  status: ChatStatus;
  model_response: BackendModelResponse;
};

export type GuardrailCheckRequestBody = {
  sql_query: string;
  business_id: string;
  branch_id?: string | null;
};

export type GuardrailCheckResponseData = {
  is_safe: boolean;
  issues: string[];
  sanitized_sql: string | null;
};

export type SessionCreateRequestBody = {
  business_id: string;
  branch_id?: string | null;
  user_id: string;
  title?: string | null;
};

export type SessionResponseData = {
  session_id: string;
  title: string | null;
  created_at: string;
};

export type SessionSummaryData = {
  session_id: string;
  title: string | null;
  created_at: string;
  business_id: string;
  branch_id: string | null;
  user_id: string;
  last_message_at: string | null;
};

export type SessionListResponseData = {
  sessions: SessionSummaryData[];
  limit: number;
  offset: number;
};

export type MessageRecordData = {
  message_id: string;
  session_id: string;
  user_prompt: string;
  status: ChatStatus;
  model_response: BackendModelResponse | null;
  created_at: string;
};

export type MessageListResponseData = {
  session_id: string;
  messages: MessageRecordData[];
};

export const chatWithAdvisor = (body: ChatRequestBody) =>
  api<ChatResponseData>("/ai/advisor/chat", { method: "POST", body });

export const checkAdvisorGuardrails = (body: GuardrailCheckRequestBody) =>
  api<GuardrailCheckResponseData>("/ai/advisor/guardrails/check", { method: "POST", body });

export const createAdvisorSession = (body: SessionCreateRequestBody) =>
  api<SessionResponseData>("/ai/advisor/sessions", { method: "POST", body });

export function listAdvisorSessions(
  business_id: string,
  params?: { user_id?: string | null; limit?: number; offset?: number },
): Promise<SessionListResponseData> {
  const qs = new URLSearchParams();
  if (params?.user_id) qs.set("user_id", params.user_id);
  if (params?.limit !== undefined) qs.set("limit", String(params.limit));
  if (params?.offset !== undefined) qs.set("offset", String(params.offset));
  const query = qs.toString();
  return api<SessionListResponseData>(
    `/ai/advisor/sessions/${encodeURIComponent(business_id)}${query ? `?${query}` : ""}`,
  );
}

export const listAdvisorMessages = (session_id: string) =>
  api<MessageListResponseData>(`/ai/advisor/sessions/${encodeURIComponent(session_id)}/messages`);

export type SessionRenameRequestBody = {
  /** 1 to 100 characters, not blank; the service trims it */
  title: string;
};

/** PATCH /ai/advisor/sessions/{session_id}: the session's own user only (404 otherwise) */
export const renameAdvisorSession = (session_id: string, body: SessionRenameRequestBody) =>
  api<SessionSummaryData>(`/ai/advisor/sessions/${encodeURIComponent(session_id)}`, { method: "PATCH", body });

/** DELETE /ai/advisor/sessions/{session_id}: the session and its messages, 204; the session's own user only (404 otherwise) */
export const deleteAdvisorSession = (session_id: string) =>
  api<unknown>(`/ai/advisor/sessions/${encodeURIComponent(session_id)}`, { method: "DELETE" });

const CITATION_MAP: Record<string, { type: ReferenceType; label: string }> = {
  sales: { type: "sale", label: "Sales records" },
  sale_items: { type: "sale", label: "Sale items" },
  invoices: { type: "invoice", label: "Invoices" },
  bills: { type: "bill", label: "Bills" },
  transactions: { type: "transaction", label: "Transactions" },
  financial_accounts: { type: "financial_account", label: "Financial accounts" },
  branches: { type: "report", label: "Branch records" },
  items: { type: "report", label: "Inventory items" },
  business_categories: { type: "report", label: "Expense categories" },
  monthly_reports: { type: "report", label: "Monthly reports" },
};

function mapCitationToReference(citation: string): Reference {
  const key = citation.trim().toLowerCase();
  const mapped = CITATION_MAP[key];
  if (mapped) {
    return { type: mapped.type, label: mapped.label, record_id: null };
  }
  const clean = key.replace(/_/g, " ").trim();
  const label = clean ? `${clean.charAt(0).toUpperCase()}${clean.slice(1)}` : citation;
  return { type: "report", label, record_id: null };
}

export function mapBackendModelResponse(
  raw: BackendModelResponse | ModelResponse | null | undefined,
  status: ChatStatus,
  context: {
    business_id: string;
    branch_id: string | null;
    scope_label: string;
    exchange_rate: number;
  },
): ModelResponse {
  if (!raw) {
    return {
      answer: "",
      answer_format: "text",
      period: null,
      highlights: [],
      table: null,
      chart: null,
      sql: "",
      row_count: 0,
      scope: { business_id: context.business_id, branch_id: context.branch_id },
      notes: [],
      references: [],
      available: [],
      follow_up_suggestions: [],
      reason: status === "INCONCLUSIVE" ? "No data available for this query." : null,
      error:
        status === "ERROR"
          ? { code: "ANSWER_FAILED", message: "I couldn't finish this answer. Please try again." }
          : null,
      exchange_rate: context.exchange_rate,
      scope_label: context.scope_label,
    };
  }

  if ("answer_format" in raw && "highlights" in raw) {
    return raw;
  }

  const backend = raw as BackendModelResponse;
  const narrative = backend.narrative ?? "";
  const hasTable =
    Boolean(backend.table_data) &&
    Array.isArray(backend.table_data?.columns) &&
    backend.table_data.columns.length > 0 &&
    Array.isArray(backend.table_data?.rows) &&
    backend.table_data.rows.length > 0;

  let table: ResultTable | null = null;
  if (hasTable && backend.table_data) {
    const cols = [...backend.table_data.columns];
    const rows: (string | number | null)[][] = backend.table_data.rows.map((r) =>
      r.map((cell) => (typeof cell === "boolean" ? String(cell) : (cell ?? null))),
    );
    table = { columns: cols, rows };
  }

  const rawChart = backend.chart_config;
  const hasValidChart =
    Boolean(rawChart) &&
    rawChart?.type !== "none" &&
    Boolean(rawChart?.x) &&
    Array.isArray(rawChart?.y) &&
    rawChart.y.length > 0 &&
    table !== null &&
    table.columns.includes(rawChart.x!) &&
    rawChart.y.every((col) => table!.columns.includes(col));

  let chart: ChartSpec | null = null;
  if (hasValidChart && rawChart && table) {
    const type = rawChart.type as "bar" | "line" | "donut";
    const x = rawChart.x!;
    const y = rawChart.y;
    if (type === "donut" && !table.columns.some((c) => c.endsWith("_khr")) && y[0]) {
      const yIdx = table.columns.indexOf(y[0]);
      if (yIdx >= 0) {
        table = {
          columns: [...table.columns, "amount_khr"],
          rows: table.rows.map((r) => [
            ...r,
            Math.round(Number(r[yIdx] ?? 0) * context.exchange_rate),
          ]),
        };
      }
    }
    const cleanLabel = (col: string) => {
      const base = col.replace(/_(usd|khr)$/, "").replace(/_/g, " ").trim();
      return base ? `${base.charAt(0).toUpperCase()}${base.slice(1)}` : col;
    };
    // Two periods side by side ("Last month vs This month by category"); otherwise the measures
    const joiner = y.length === 2 && /month|^[a-z]+_usd$/.test(y[0]) && /month|^[a-z]+_usd$/.test(y[1]) ? " vs " : " & ";
    const chartTitle = `${y.map(cleanLabel).join(joiner)} by ${cleanLabel(x).toLowerCase()}`;
    chart = { type, x, y, title: chartTitle };
  }

  const answer_format: AnswerFormat = chart ? "chart" : table ? "table" : "text";
  const notes: AnswerNote[] = [];
  if (backend.truncated) {
    notes.push({
      kind: "info",
      title: null,
      text: "Showing the first 500 rows matching your query.",
    });
  }

  if (backend.insight && backend.insight.trim()) {
    notes.push({ kind: "insight", title: null, text: backend.insight.trim() });
  }
  const highlights: Highlight[] = Array.isArray(backend.highlights)
    ? backend.highlights.map((h) => ({
        label: h.label,
        value: h.value,
        currency: h.currency ?? "USD",
        change: h.change_pct == null || !h.against ? null : { percent: h.change_pct, against: h.against },
        rise_is_bad: Boolean(h.rise_is_bad),
      }))
    : [];

  const references: Reference[] = Array.isArray(backend.citations)
    ? backend.citations.map(mapCitationToReference)
    : [];

  const isRefusal =
    status === "INCONCLUSIVE" &&
    (!backend.sql_executed || /only|cannot|can't|branch|business/i.test(narrative));

  return {
    answer: narrative,
    answer_format,
    period: null,
    highlights,
    table,
    chart,
    sql: backend.sql_executed ?? "",
    row_count: backend.row_count ?? (table ? table.rows.length : 0),
    scope: { business_id: context.business_id, branch_id: context.branch_id },
    notes,
    references,
    available: [],
    follow_up_suggestions: Array.isArray(backend.follow_up_suggestions) ? backend.follow_up_suggestions.slice(0, 3) : [],
    reason: status === "INCONCLUSIVE" && !isRefusal ? narrative || "No data for this period" : null,
    error:
      status === "ERROR"
        ? {
            code: "ANSWER_FAILED",
            message: backend.error || narrative || "I couldn't finish this answer. Please try again.",
          }
        : null,
    exchange_rate: context.exchange_rate,
    scope_label: context.scope_label,
  };
}

export function mapSessionSummary(item: SessionSummaryData): ChatSession {
  return {
    session_id: item.session_id,
    title: item.title,
    created_at: item.created_at,
    last_message_at: item.last_message_at,
    user_id: item.user_id,
    business_id: item.business_id,
  };
}

export function mapMessageRecord(
  item: MessageRecordData,
  context: {
    business_id: string;
    branch_id: string | null;
    scope_label: string;
    exchange_rate: number;
  },
): ChatMessage {
  return {
    message_id: item.message_id,
    session_id: item.session_id,
    user_prompt: item.user_prompt,
    status: item.status,
    model_response: mapBackendModelResponse(item.model_response, item.status, context),
    created_at: item.created_at,
  };
}

