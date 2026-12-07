import "server-only";

import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "@/lib/session/cookies";
import { gatewayFetch, gatewayUrl } from "./gateway";

export type UpstreamEvent = { name: string; data: unknown };

/**
 * POST /ai/advisor/chat/stream through the gateway, as the signed-in user. Yields the service's server-sent events
 * (`status`, `delta`, `done`, `error`). A refusal before the stream starts (e.g. 429) comes back as one `error` event.
 */
export async function* streamAdvisorChat(body: unknown, signal: AbortSignal): AsyncGenerator<UpstreamEvent> {
  const base = gatewayUrl();
  if (!base) {
    yield { name: "error", data: { status: 0, code: "NETWORK_ERROR", detail: "GATEWAY_URL is not set in environment" } };
    return;
  }
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  let response: Response;
  try {
    response = await gatewayFetch(`${base}/api/v1/ai/advisor/chat/stream`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
    });
  } catch {
    yield { name: "error", data: { status: 0, code: "NETWORK_ERROR", detail: "The service could not be reached" } };
    return;
  }
  if (!response.ok || !response.body) {
    const envelope = (await response.json().catch(() => ({}))) as { code?: string; message?: string; detail?: unknown };
    yield {
      name: "error",
      data: {
        status: response.status,
        code: envelope.code,
        detail: envelope.message ?? (typeof envelope.detail === "string" ? envelope.detail : ""),
      },
    };
    return;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let end: number;
      while ((end = buffer.indexOf("\n\n")) !== -1) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const name = /^event: (.*)$/m.exec(block)?.[1];
        const data = /^data: (.*)$/m.exec(block)?.[1];
        if (!name || data === undefined) continue;
        try {
          yield { name, data: JSON.parse(data) };
        } catch {
          // a half-written event is dropped
        }
      }
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}
