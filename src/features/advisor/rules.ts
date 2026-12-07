import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { ModelResponse, Reference } from "@/lib/types/ai-chat";

export const TITLE_MAX = 100;
export const PROMPT_MAX = 1000;
export const COUNTER_FROM = 900;

/** The first `max` code points, so a title never cuts an emoji or a Khmer cluster in half */
export function cutAt(text: string, max: number): string {
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join("");
}

/** Derive a concise history label without changing the original user message. */
export function titleFromPrompt(prompt: string): string {
  const normalized = prompt.trim().replace(/\s+/gu, " ").replace(/[?.!,;:]+$/u, "");
  if (!normalized) return "";

  const letters = normalized.match(/\p{L}/gu) ?? [];
  const latinLetters = normalized.match(/\p{Script=Latin}/gu) ?? [];
  const mostlyEnglish = letters.length > 0 && latinLetters.length / letters.length >= 0.7;
  if (!mostlyEnglish) return cutAt(normalized, TITLE_MAX);

  const summary = normalized
    .replace(/^(?:please\s+)?(?:can|could|would|will)\s+you\s+/iu, "")
    .replace(/^(?:please\s+)?(?:i want to know|i would like to know|i'd like to know)\s+/iu, "")
    .replace(/^(?:please\s+)?(?:tell|show|give|find|list|calculate|explain|summarize|analyze|check)\s+(?:(?:me|my|our|the)\s+)?/iu, "")
    .replace(/^(?:how much|how many)\s+/iu, "")
    .replace(/^(?:what|which|who|where|when|why|how)\s+/iu, "")
    .replace(/\b(?:did|do|does|will|would|can|could|should|is|are|was|were|has|have|had)\s+(?:we|i|you|my|our|the business)\s+(?:make|earn|generate|sell|have|record|get|receive)\b/giu, " ")
    .replace(/\b(?:earned|earn)\s+the\s+most\b/giu, "earnings")
    .replace(/\b(?:caused|cause)\s+(?:my|our|the)?\s*/giu, "")
    .replace(/\b(?:my|our|we|i|you|me|the|a|an|please|to)\b/giu, " ")
    .replace(/\b(?:did|do|does|will|would|could|can|should|is|are|was|were|has|have|had)\b/giu, " ")
    .replace(/\s+/gu, " ")
    .replace(/^[,;:–—-]+|[,;:–—-]+$/gu, "")
    .trim();

  const title = summary || normalized;
  const points = Array.from(title);
  points[0] = points[0].toLocaleUpperCase();
  return cutAt(points.join(""), TITLE_MAX);
}

/** A session the AI service has not created yet (its first question is still on the way) */
export const PENDING_SESSION_PREFIX = "pending-session-";
export const isPendingSession = (session_id: string): boolean => session_id.startsWith(PENDING_SESSION_PREFIX);

/** Code of a rename / delete that the deployed AI service cannot do yet: before it has the
    PATCH / DELETE /ai/advisor/sessions/{session_id} routes, it answers 405 Method Not Allowed.
    The change then stays in this browser only, as before; once the service is redeployed it is saved. */
export const SESSION_EDIT_NOT_DEPLOYED = "SESSION_EDIT_NOT_DEPLOYED";

export type TitleProblem = "blank" | "too_long";

export function checkTitle(value: string): TitleProblem | null {
  const trimmed = value.trim();
  if (trimmed === "") return "blank";
  if (Array.from(trimmed).length > TITLE_MAX) return "too_long";
  return null;
}

export const canSendPrompt = (prompt: string): boolean => prompt.trim() !== "";

/** A message the service has saved (the only kind that can be edited), as opposed to one still being made here */
export const isSavedMessage = (message_id: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(message_id);

export const firstNameOf = (user_name: string): string => user_name.trim().split(/\s+/)[0] ?? "";

const khr = (amount: number) => `${formatMoney(amount, "KHR", { symbol: false })} KHR`;

export function withEquivalent(amount: number, currency: Currency, exchange_rate: number): string {
  const primary = currency === "USD" ? formatMoney(amount, "USD") : khr(amount);
  return `${primary} (${equivalentLine(amount, currency, exchange_rate)})`;
}

export function equivalentLine(amount: number, currency: Currency, exchange_rate: number): string {
  if (currency === "USD") return `≈ ${khr(Math.round(amount * exchange_rate))}`;
  return `≈ ${formatMoney(Math.round((amount / exchange_rate) * 100) / 100, "USD")}`;
}

export const khrOf = (usd: number, exchange_rate: number): number => Math.round(usd * exchange_rate);

export function hasUsdTotals(response: Pick<ModelResponse, "highlights" | "table">): boolean {
  return response.highlights.some((highlight) => highlight.currency === "USD") || (response.table?.columns.some((column) => column.endsWith("_usd")) ?? false);
}

export function pageFor(reference: Pick<Reference, "type" | "record_id">): string | null {
  if (reference.type === "sale" && reference.record_id) return `/items/sales/${reference.record_id}`;
  if (reference.type === "bill" && reference.record_id) return `/financial-records/bills/${reference.record_id}`;
  return null;
}
