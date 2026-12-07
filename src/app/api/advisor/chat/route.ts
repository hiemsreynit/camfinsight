import { getMe } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { streamAdvisorChat } from "@/lib/api/advisor-stream";
import {
  checkAdvisorGuardrails,
  createAdvisorSession,
  mapBackendModelResponse,
  type AdvisorLanguage,
  type BackendModelResponse,
  type GuardrailCheckResponseData,
} from "@/lib/api/advisor";
import { answer } from "@/features/advisor/content";
import type { LiveAdvisorChatTurn } from "@/features/advisor/actions";
import type { ChatStatus } from "@/lib/types/ai-chat";

type Params = {
  session_id?: string | null;
  business_id: string;
  branch_id?: string | null;
  message: string;
  title?: string | null;
  language?: AdvisorLanguage;
  scope_label?: string | null;
  exchange_rate?: number | null;
  /** Editing a question: this saved message and every later one are replaced by the new turn */
  replaces_message_id?: string | null;
};

type DoneData = { session_id: string; message_id: string; status: ChatStatus; model_response: BackendModelResponse };

const failure = (code: string, message: string) => ({ code, message });

/**
 * The advisor's answer as server-sent events, so it shows as it is written: `session` (the id, once there is one),
 * `status`, `delta` (a piece of the answer), `reset` (drop the text shown so far), `visual` (the answer will carry a chart), then `done` (the whole turn, as the server action returned it) or `error`.
 * A route and not a server action: an action returns only when it has finished.
 */
export async function POST(request: Request) {
  const params = (await request.json().catch(() => null)) as Params | null;
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (name: string, data: unknown) =>
        controller.enqueue(encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
      try {
        if (!params || typeof params.message !== "string" || typeof params.business_id !== "string") {
          send("error", failure("VALIDATION_ERROR", "The question is missing."));
          return;
        }
        const me = await getMe();
        const business_id = me.business_id ?? me.business?.business_id ?? params.business_id;
        const user_id = me.user_id;
        const branch_id = me.role_name === "BRANCH_MANAGER" ? (me.branch_id ?? null) : (params.branch_id ?? null);

        let session_id = params.session_id ?? null;
        if (!session_id) {
          const created = await createAdvisorSession({ business_id, branch_id, user_id, title: params.title ?? null });
          session_id = created.session_id;
        }
        send("session", { session_id });

        const message = params.message.trim().length < 2 ? `${params.message.trim()}?` : params.message.trim();
        const upstream = streamAdvisorChat(
          {
            session_id,
            business_id,
            branch_id,
            user_id,
            message,
            language: params.language ?? "en",
            ...(params.replaces_message_id ? { replaces_message_id: params.replaces_message_id } : {}),
          },
          request.signal,
        );

        for await (const event of upstream) {
          if (event.name === "status" || event.name === "delta" || event.name === "reset" || event.name === "visual") {
            send(event.name, event.data);
          } else if (event.name === "error") {
            const error = event.data as { status?: number; code?: string; detail?: string };
            const code = error.code ?? (error.status === 429 ? "RATE_LIMIT_EXCEEDED" : error.status === 404 ? "NOT_FOUND" : "UNAVAILABLE");
            send("error", failure(code, error.detail || "I couldn't finish this answer. Please try again."));
            return;
          } else if (event.name === "done") {
            const chat = event.data as DoneData;
            let guardrails: GuardrailCheckResponseData | null = null;
            if (chat.model_response?.sql_executed) {
              guardrails = await checkAdvisorGuardrails({
                sql_query: chat.model_response.sql_executed,
                business_id,
                branch_id,
              });
            }
            const model_response = mapBackendModelResponse(chat.model_response, chat.status, {
              business_id,
              branch_id,
              scope_label: params.scope_label || answer.allBranches,
              exchange_rate: params.exchange_rate ?? 0,
            });
            if (guardrails?.sanitized_sql) model_response.sql = guardrails.sanitized_sql;
            const turn: LiveAdvisorChatTurn = {
              session_id: chat.session_id,
              message_id: chat.message_id,
              status: chat.status,
              model_response,
              created_at: new Date().toISOString(),
              guardrails,
            };
            send("done", turn);
            return;
          }
        }
        send("error", failure("UNAVAILABLE", "I couldn't finish this answer. Please try again."));
      } catch (error) {
        if (error instanceof ApiError) {
          send("error", failure(error.code, error.message || "I couldn't finish this answer. Please try again."));
        } else {
          send("error", failure("UNAVAILABLE", "I couldn't finish this answer. Please try again."));
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
