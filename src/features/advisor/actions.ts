"use server";

import {
  chatWithAdvisor,
  checkAdvisorGuardrails,
  createAdvisorSession,
  deleteAdvisorSession,
  listAdvisorMessages,
  listAdvisorSessions,
  renameAdvisorSession,
  mapBackendModelResponse,
  mapMessageRecord,
  mapSessionSummary,
  type AdvisorLanguage,
  type GuardrailCheckResponseData,
} from "@/lib/api/advisor";
import { getMe } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { getBusinessForViewer, listBranchesForViewer } from "@/lib/api/viewer-business";
import type { ChatMessage, ChatSession, ChatStatus, ModelResponse } from "@/lib/types/ai-chat";
import type { Branch } from "@/lib/types/business-and-branches";
import { answer } from "./content";
import { SESSION_EDIT_NOT_DEPLOYED, titleFromPrompt } from "./rules";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export type LiveAdvisorSessionsBundle = {
  business_id: string;
  exchange_rate: number;
  branches: Branch[];
  sessions: ChatSession[];
};

export type LiveAdvisorChatTurn = {
  session_id: string;
  message_id: string;
  status: ChatStatus;
  model_response: ModelResponse;
  created_at: string;
  guardrails?: GuardrailCheckResponseData | null;
};

export async function loadAdvisorSessionsAction(): Promise<ActionResult<LiveAdvisorSessionsBundle>> {
  try {
    const [me, business, branchesList] = await Promise.all([getMe(), getBusinessForViewer(), listBranchesForViewer()]);

    const business_id = business.business_id ?? me.business_id ?? me.business?.business_id ?? "";
    if (!business_id) {
      return { ok: false, code: "NO_BUSINESS", message: "No business found for the current user." };
    }

    const exchange_rate = business.exchange_rate;
    const branches: Branch[] = branchesList;

    const sessionList = await listAdvisorSessions(business_id, {
      user_id: me.user_id,
      limit: 100,
      offset: 0,
    });

    return {
      ok: true,
      data: {
        business_id,
        exchange_rate,
        branches,
        sessions: (sessionList.sessions ?? []).map((item) => {
          const session = mapSessionSummary(item);
          return { ...session, title: session.title ? titleFromPrompt(session.title) : session.title };
        }),
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message || "We couldn't load your conversations." };
    }
    return { ok: false, code: "UNAVAILABLE", message: "We couldn't load your conversations." };
  }
}

export async function loadAdvisorSessionMessagesAction(params: {
  session_id: string;
  business_id?: string | null;
  branch_id?: string | null;
  scope_label?: string | null;
  exchange_rate?: number | null;
}): Promise<ActionResult<ChatMessage[]>> {
  try {
    const res = await listAdvisorMessages(params.session_id);
    if (!params.business_id || !params.exchange_rate || params.exchange_rate <= 0) {
      return { ok: false, code: "MISSING_BUSINESS_CONTEXT", message: "Business context is required to display this conversation." };
    }
    const context = {
      business_id: params.business_id,
      branch_id: params.branch_id ?? null,
      scope_label: params.scope_label || answer.allBranches,
      exchange_rate: params.exchange_rate,
    };
    const messages = (res.messages ?? []).map((item) => mapMessageRecord(item, context));
    return { ok: true, data: messages };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message || "We couldn't load this conversation." };
    }
    return { ok: false, code: "UNAVAILABLE", message: "We couldn't load this conversation." };
  }
}

export async function createAdvisorSessionAction(params: {
  business_id: string;
  branch_id?: string | null;
  user_id: string;
  title?: string | null;
}): Promise<ActionResult<ChatSession>> {
  try {
    const me = await getMe();
    const business_id = me.business_id ?? me.business?.business_id ?? params.business_id;
    const user_id = me.user_id;
    const branch_id = me.role_name === "BRANCH_MANAGER" ? (me.branch_id ?? null) : (params.branch_id ?? null);

    const created = await createAdvisorSession({
      business_id,
      branch_id,
      user_id,
      title: params.title ?? null,
    });
    return {
      ok: true,
      data: {
        session_id: created.session_id,
        title: created.title,
        created_at: created.created_at,
        last_message_at: null,
        user_id,
        business_id,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message || "We couldn't start a new conversation. Please try again." };
    }
    return { ok: false, code: "UNAVAILABLE", message: "We couldn't start a new conversation. Please try again." };
  }
}

function sessionEditFailure(error: unknown, fallback: string): { ok: false; code: string; message: string } {
  if (error instanceof ApiError) {
    // The deployed AI service has no PATCH / DELETE route for sessions yet
    if (error.status === 405 || error.status === 501) return { ok: false, code: SESSION_EDIT_NOT_DEPLOYED, message: fallback };
    return { ok: false, code: error.code, message: error.message || fallback };
  }
  return { ok: false, code: "UNAVAILABLE", message: fallback };
}

export async function renameAdvisorSessionAction(params: { session_id: string; title: string }): Promise<ActionResult<ChatSession>> {
  try {
    const updated = await renameAdvisorSession(params.session_id, { title: params.title.trim() });
    return { ok: true, data: mapSessionSummary(updated) };
  } catch (error) {
    return sessionEditFailure(error, "We couldn't rename this conversation.");
  }
}

export async function deleteAdvisorSessionAction(params: { session_id: string }): Promise<ActionResult<null>> {
  try {
    await deleteAdvisorSession(params.session_id);
    return { ok: true, data: null };
  } catch (error) {
    // Already gone (or never this user's): the list is right to drop it
    if (error instanceof ApiError && error.status === 404) return { ok: true, data: null };
    return sessionEditFailure(error, "We couldn't delete this conversation.");
  }
}

export async function sendAdvisorChatMessageAction(params: {
  session_id?: string | null;
  business_id: string;
  branch_id?: string | null;
  user_id: string;
  message: string;
  title?: string | null;
  language?: AdvisorLanguage;
  scope_label?: string | null;
  exchange_rate?: number | null;
}): Promise<ActionResult<LiveAdvisorChatTurn>> {
  try {
    const me = await getMe();
    const business_id = me.business_id ?? me.business?.business_id ?? params.business_id;
    const user_id = me.user_id;
    const branch_id = me.role_name === "BRANCH_MANAGER" ? (me.branch_id ?? null) : (params.branch_id ?? null);

    let targetSessionId = params.session_id ?? null;
    if (!targetSessionId) {
      const created = await createAdvisorSession({
        business_id,
        branch_id,
        user_id,
        title: params.title ?? null,
      });
      targetSessionId = created.session_id;
    }

    const normalizedMessage =
      params.message.trim().length < 2 ? `${params.message.trim()}?` : params.message.trim();

    const chatRes = await chatWithAdvisor({
      session_id: targetSessionId,
      business_id,
      branch_id,
      user_id,
      message: normalizedMessage,
      language: params.language ?? "en",
    });

    let guardrails: GuardrailCheckResponseData | null = null;
    const sqlExecuted = chatRes.model_response?.sql_executed;
    if (sqlExecuted) {
      guardrails = await checkAdvisorGuardrails({
        sql_query: sqlExecuted,
        business_id,
        branch_id,
      });
    }

    const mappedResponse = mapBackendModelResponse(chatRes.model_response, chatRes.status, {
      business_id,
      branch_id,
      scope_label: params.scope_label || answer.allBranches,
      exchange_rate: params.exchange_rate ?? 0,
    });

    if (guardrails?.sanitized_sql) {
      mappedResponse.sql = guardrails.sanitized_sql;
    }

    return {
      ok: true,
      data: {
        session_id: chatRes.session_id,
        message_id: chatRes.message_id,
        status: chatRes.status,
        model_response: mappedResponse,
        created_at: new Date().toISOString(),
        guardrails,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        code: error.code,
        message: error.message || "I couldn't finish this answer. Please try again.",
      };
    }
    return {
      ok: false,
      code: "UNAVAILABLE",
      message: "I couldn't finish this answer. Please try again.",
    };
  }
}

export async function checkAdvisorSqlGuardrailsAction(params: {
  sql_query: string;
  business_id: string;
  branch_id?: string | null;
}): Promise<ActionResult<GuardrailCheckResponseData>> {
  try {
    const me = await getMe();
    const business_id = me.business_id ?? me.business?.business_id ?? params.business_id;
    const branch_id = me.role_name === "BRANCH_MANAGER" ? (me.branch_id ?? null) : (params.branch_id ?? null);

    const data = await checkAdvisorGuardrails({
      sql_query: params.sql_query,
      business_id,
      branch_id,
    });
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message };
    }
    return { ok: false, code: "UNAVAILABLE", message: "We couldn't check this query. Please try again." };
  }
}
