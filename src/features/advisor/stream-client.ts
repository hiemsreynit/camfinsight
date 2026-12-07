import type { ActionResult, LiveAdvisorChatTurn } from "./actions";

export type StreamParams = {
  session_id: string | null;
  business_id: string;
  branch_id: string | null;
  message: string;
  title?: string | null;
  language: "km" | "en";
  scope_label: string;
  exchange_rate: number;
  replaces_message_id?: string | null;
};

const FAILED = "I couldn't finish this answer. Please try again.";

/**
 * Asks the advisor through /api/advisor/chat and reads the answer as it is written: `onDelta` gets each piece of the
 * text. Resolves like the server action did, with the whole turn (or the failure), when the stream ends.
 */
export async function streamAdvisorTurn(
  params: StreamParams,
  onDelta: (text: string) => void,
  onReset: () => void,
  onVisual: () => void,
  signal: AbortSignal,
): Promise<ActionResult<LiveAdvisorChatTurn>> {
  let response: Response;
  try {
    response = await fetch("/api/advisor/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      signal,
    });
  } catch {
    return { ok: false, code: "NETWORK_ERROR", message: FAILED };
  }
  if (!response.body) return { ok: false, code: "UNAVAILABLE", message: FAILED };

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
        const raw = /^data: (.*)$/m.exec(block)?.[1];
        if (!name || raw === undefined) continue;
        const data = JSON.parse(raw) as Record<string, unknown>;
        if (name === "delta" && typeof data.text === "string") onDelta(data.text);
        else if (name === "reset") onReset();
        else if (name === "visual") onVisual();
        else if (name === "done") return { ok: true, data: data as unknown as LiveAdvisorChatTurn };
        else if (name === "error") {
          return { ok: false, code: String(data.code ?? "UNAVAILABLE"), message: String(data.message || FAILED) };
        }
      }
    }
  } catch {
    if (signal.aborted) return { ok: false, code: "ABORTED", message: "" };
    return { ok: false, code: "NETWORK_ERROR", message: FAILED };
  }
  return { ok: false, code: "UNAVAILABLE", message: FAILED };
}
