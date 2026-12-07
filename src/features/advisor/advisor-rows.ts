import type { ChatMessage, ChatSession } from "@/lib/types/ai-chat";

export type AdvisorRows = {
  chat_sessions: ChatSession[];
  chat_messages: ChatMessage[];
};

export function createSession(rows: AdvisorRows, session: ChatSession): AdvisorRows {
  return { ...rows, chat_sessions: [session, ...rows.chat_sessions] };
}

export function commitTurn(rows: AdvisorRows, message: ChatMessage): AdvisorRows {
  return {
    chat_sessions: rows.chat_sessions.map((session) => (session.session_id === message.session_id ? { ...session, last_message_at: message.created_at } : session)),
    chat_messages: [...rows.chat_messages, message],
  };
}

export function replaceTurn(rows: AdvisorRows, message_id: string, next: Pick<ChatMessage, "status" | "model_response" | "created_at">): AdvisorRows {
  const found = rows.chat_messages.find((message) => message.message_id === message_id);
  if (!found) return rows;
  return {
    chat_sessions: rows.chat_sessions.map((session) => (session.session_id === found.session_id ? { ...session, last_message_at: next.created_at } : session)),
    chat_messages: rows.chat_messages.map((message) => (message.message_id === message_id ? { ...message, ...next } : message)),
  };
}

/** An edited question: it and every later message of its conversation are replaced by the new turn */
export function editTurn(rows: AdvisorRows, message_id: string, next: ChatMessage): AdvisorRows {
  const found = rows.chat_messages.find((message) => message.message_id === message_id);
  if (!found) return rows;
  const cut = Date.parse(found.created_at);
  return {
    chat_sessions: rows.chat_sessions.map((session) => (session.session_id === next.session_id ? { ...session, last_message_at: next.created_at } : session)),
    chat_messages: rows.chat_messages
      .filter((message) => message.session_id !== found.session_id || Date.parse(message.created_at) <= cut)
      .map((message) => (message.message_id === message_id ? next : message)),
  };
}

export function renameSession(rows: AdvisorRows, session_id: string, title: string | null): AdvisorRows {
  return { ...rows, chat_sessions: rows.chat_sessions.map((session) => (session.session_id === session_id ? { ...session, title } : session)) };
}

/** Puts back a session whose delete failed, in its place by last activity (newest first). Its messages
    were dropped with it; they load again when it is opened. */
export function restoreSession(rows: AdvisorRows, session: ChatSession): AdvisorRows {
  if (rows.chat_sessions.some((row) => row.session_id === session.session_id)) return rows;
  const activity = (row: ChatSession) => row.last_message_at ?? row.created_at;
  const at = rows.chat_sessions.findIndex((row) => activity(row) < activity(session));
  const chat_sessions = [...rows.chat_sessions];
  chat_sessions.splice(at === -1 ? chat_sessions.length : at, 0, session);
  return { ...rows, chat_sessions };
}

export function removeSession(rows: AdvisorRows, session_id: string): AdvisorRows {
  return {
    chat_sessions: rows.chat_sessions.filter((session) => session.session_id !== session_id),
    chat_messages: rows.chat_messages.filter((message) => message.session_id !== session_id),
  };
}
