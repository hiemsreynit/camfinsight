import { phnomPenhDay } from "@/lib/format";
import type { ChatMessage, ChatSession } from "@/lib/types/ai-chat";

export const lastActivity = (session: ChatSession): string => session.last_message_at ?? session.created_at;

/** Newest first; a tie keeps the later `created_at` first */
const newestFirst = (a: ChatSession, b: ChatSession) => Date.parse(lastActivity(b)) - Date.parse(lastActivity(a)) || Date.parse(b.created_at) - Date.parse(a.created_at);

export function visibleSessions(sessions: ChatSession[], user_id: string | null): ChatSession[] {
  if (user_id === null) return [];
  return sessions.filter((session) => session.user_id === user_id).sort(newestFirst);
}

export const sessionOf = (visible: ChatSession[], session_id: string): ChatSession | undefined => visible.find((session) => session.session_id === session_id);

export function messagesOf(messages: ChatMessage[], session_id: string): ChatMessage[] {
  return messages.filter((message) => message.session_id === session_id).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

export type SessionGroupKey = "today" | "yesterday" | "previous7" | "earlier";
export type SessionGroup = { key: SessionGroupKey; sessions: ChatSession[] };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export function groupSessions(visible: ChatSession[], now: string): SessionGroup[] {
  const today = phnomPenhDay(now);
  const groups: Record<SessionGroupKey, ChatSession[]> = { today: [], yesterday: [], previous7: [], earlier: [] };
  for (const session of visible) {
    const age = daysBetween(phnomPenhDay(lastActivity(session)), today);
    const key: SessionGroupKey = age <= 0 ? "today" : age === 1 ? "yesterday" : age <= 7 ? "previous7" : "earlier";
    groups[key].push(session);
  }
  return (["today", "yesterday", "previous7", "earlier"] as const).filter((key) => groups[key].length > 0).map((key) => ({ key, sessions: groups[key] }));
}

export function searchSessions(visible: ChatSession[], text: string): ChatSession[] {
  const needle = text.trim().toLowerCase();
  if (needle === "") return visible;
  return visible.filter((session) => (session.title ?? "").toLowerCase().includes(needle));
}
