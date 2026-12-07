"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { notify } from "@/components/shared/toaster";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { branchScope } from "@/lib/permissions";
import { useSessionUser } from "@/lib/session/session-user";
import type { Branch, Business } from "@/lib/types/business-and-branches";
import type { RoleName, User } from "@/lib/types/authentication";
import type { ChatMessage, ChatStatus, ModelResponse } from "@/lib/types/ai-chat";
import {
  deleteAdvisorSessionAction,
  loadAdvisorSessionMessagesAction,
  loadAdvisorSessionsAction,
  renameAdvisorSessionAction,
} from "./actions";
import { streamAdvisorTurn } from "./stream-client";
import {
  commitTurn,
  editTurn,
  createSession,
  removeSession as removeSessionRow,
  renameSession as renameSessionRow,
  replaceTurn,
  restoreSession,
  type AdvisorRows,
} from "./advisor-rows";
import { answer, cards, remove as removeText, rename as renameText } from "./content";
import { PENDING_SESSION_PREFIX, SESSION_EDIT_NOT_DEPLOYED, isPendingSession, isSavedMessage, titleFromPrompt } from "./rules";
import { readSavedDrafts, saveDrafts } from "./draft-storage";

export const NEW_DRAFT = "new";

export type Working = {
  session_id: string;
  is_first_turn: boolean;
  user_prompt: string;
  replaces: string | null;
  phase: "steps";
  steps_done: number;
  words_shown: number;
  /** The answer will carry a chart or table: the working turn says so while the text is written */
  visual?: boolean;
  /** The turn is an edited question: it replaces the message and every later one */
  edited?: boolean;
  status: ChatStatus;
  model_response: ModelResponse;
};

export type AskInput = {
  viewer: { user_id: string; role_name: RoleName; branch_id?: string | null; language?: "km" | "en" | null };
  rows: { business: Pick<Business, "business_id" | "exchange_rate">; branches: Branch[] };
};

type Value = {
  rows: AdvisorRows;
  status: "loading" | "ready" | "error";
  errorMessage: string;
  reloadSessions: () => void;
  ensureSessionMessages: (session_id: string) => void;
  isSessionLoading: (session_id: string) => boolean;
  /** The saved id of a conversation that was opened under a temporary one (the address keeps the temporary id) */
  resolveSession: (session_id: string) => string;
  rateLimited: boolean;
  clearRateLimited: () => void;
  drafts: Record<string, string>;
  setDraft: (key: string, text: string) => void;
  working: Working | null;
  ask: (
    input: AskInput & {
      session_id: string | null;
      prompt: string;
      onSessionResolved?: (real_session_id: string) => void;
    },
  ) => string | null;
  retry: (input: AskInput & { message_id: string }) => boolean;
  edit: (input: AskInput & { message_id: string; prompt: string }) => boolean;
  stop: () => { first_turn: boolean } | null;
  rename: (session_id: string, title: string) => void;
  remove: (session_id: string) => void;
  started: string | null;
  clearStarted: () => void;
  finished: { n: number; session_id: string; text: string };
};

const Context = createContext<Value | null>(null);

const EMPTY_ROWS: AdvisorRows = {
  chat_sessions: [],
  chat_messages: [],
};

function makePendingModelResponse(ctx: {
  business_id: string;
  branch_id: string | null;
  scope_label: string;
  exchange_rate: number;
}): ModelResponse {
  return {
    answer: "",
    answer_format: "text",
    period: null,
    highlights: [],
    table: null,
    chart: null,
    sql: "",
    row_count: 0,
    scope: { business_id: ctx.business_id, branch_id: ctx.branch_id },
    notes: [],
    references: [],
    available: [],
    follow_up_suggestions: [],
    reason: null,
    error: null,
    exchange_rate: ctx.exchange_rate,
    scope_label: ctx.scope_label,
  };
}

export function AdvisorRowsProvider({ children }: { children: React.ReactNode }) {
  const sessionUser = useSessionUser();
  const user = useCurrentUser() as (User & { user_id: string }) | null;
  const { rows: sharedRows, update: updateShared } = useBusinessRows();

  const [rows, setRows] = useState<AdvisorRows>(EMPTY_ROWS);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadCount, setReloadCount] = useState(0);
  const [loadingSessions, setLoadingSessions] = useState<Record<string, boolean>>({});
  const loadedSessions = useRef<Set<string>>(new Set());
  const [savedAs, setSavedAs] = useState<Record<string, string>>({});
  const [rateLimited, setRateLimited] = useState(false);

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // Unsent questions survive a reload (e.g. onto a new deploy): kept in this tab's storage, and put
  // back once the conversations have loaded (below)
  const draftsRestored = useRef(false);
  useEffect(() => {
    // Not before the restore: the first, empty drafts would wipe what the last page kept
    if (draftsRestored.current) saveDrafts(drafts);
  }, [drafts]);
  const [working, setWorking] = useState<Working | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  const [finished, setFinished] = useState({ n: 0, session_id: "", text: "" });

  const timers = useRef<{ steps?: ReturnType<typeof setTimeout>; words?: ReturnType<typeof setInterval> }>({});
  const counters = useRef({ session: 0, message: 0, request: 0 });
  const busy = useRef(false);
  const current = useRef<Working | null>(null);
  const activeRequestId = useRef<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  const clearTimers = useCallback(() => {
    clearTimeout(timers.current.steps);
    clearInterval(timers.current.words);
    timers.current = {};
  }, []);
  useEffect(() => clearTimers, [clearTimers]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadAdvisorSessionsAction().then((res) => {
      if (!active) return;
      if (!draftsRestored.current) {
        draftsRestored.current = true;
        const saved = readSavedDrafts();
        if (saved) setDrafts((all) => ({ ...saved, ...all }));
      }
      if (res.ok) {
        setRows((prev) => {
          const existingById = new Map(prev.chat_sessions.map((s) => [s.session_id, s]));
          for (const s of res.data.sessions) {
            const local = existingById.get(s.session_id);
            existingById.set(s.session_id, local?.title ? { ...s, title: local.title } : s);
          }
          return {
            ...prev,
            chat_sessions: Array.from(existingById.values()),
          };
        });
        setStatus("ready");
        updateShared((prev) => ({
          ...prev,
          branches: sessionUser ? res.data.branches : res.data.branches.length > 0 ? res.data.branches : prev.branches,
          business: {
            ...prev.business,
            business_id: res.data.business_id || prev.business.business_id,
            exchange_rate: res.data.exchange_rate || prev.business.exchange_rate,
            business_name: sessionUser?.business_name ?? prev.business.business_name,
          },
        }));
      } else {
        setErrorMessage(res.message);
        setStatus("error");
      }
    });
    return () => {
      active = false;
    };
  }, [user, reloadCount, updateShared, sessionUser]);

  const reloadSessions = useCallback(() => {
    setStatus("loading");
    setReloadCount((c) => c + 1);
  }, []);

  const ensureSessionMessages = useCallback(
    (session_id: string) => {
      if (
        !session_id ||
        session_id.startsWith("pending-session-") ||
        loadedSessions.current.has(session_id)
      ) {
        return;
      }
      loadedSessions.current.add(session_id);
      setLoadingSessions((prev) => ({ ...prev, [session_id]: true }));

      const scope = branchScope(user, null);
      const ownBranch = scope.locked
        ? sharedRows.branches.find((b) => b.branch_id === scope.branch_id)
        : undefined;
      const scope_label = ownBranch ? ownBranch.branch_name : answer.allBranches;

      void loadAdvisorSessionMessagesAction({
        session_id,
        business_id: sharedRows.business.business_id,
        branch_id: scope.branch_id,
        scope_label,
        exchange_rate: sharedRows.business.exchange_rate,
      }).then((res) => {
        setLoadingSessions((prev) => {
          const next = { ...prev };
          delete next[session_id];
          return next;
        });
        if (res.ok) {
          setRows((prev) => {
            const otherMessages = prev.chat_messages.filter((m) => m.session_id !== session_id);
            return {
              ...prev,
              chat_messages: [...otherMessages, ...res.data],
            };
          });
        } else {
          loadedSessions.current.delete(session_id);
        }
      });
    },
    [user, sharedRows.branches, sharedRows.business.business_id, sharedRows.business.exchange_rate],
  );

  const isSessionLoading = useCallback(
    (session_id: string) => Boolean(loadingSessions[session_id]),
    [loadingSessions],
  );

  const resolveSession = useCallback((session_id: string) => savedAs[session_id] ?? session_id, [savedAs]);

  const setDraft = useCallback(
    (key: string, text: string) => setDrafts((all) => ({ ...all, [key]: text })),
    [],
  );

  const finish = useCallback(
    (work: Working, message_id?: string, created_at?: string) => {
      clearTimers();
      busy.current = false;
      current.current = null;
      activeRequestId.current = null;
      // An edit takes the new turn's saved id: the old message is gone from the service
      const resolvedMessageId = work.edited
        ? (message_id ?? work.replaces ?? `advisor-message-${(counters.current.message += 1)}`)
        : (work.replaces ?? message_id ?? `advisor-message-${(counters.current.message += 1)}`);
      const resolvedTime = created_at ?? new Date().toISOString();
      const message: ChatMessage = {
        message_id: resolvedMessageId,
        user_prompt: work.user_prompt,
        status: work.status,
        model_response: work.model_response,
        created_at: resolvedTime,
        session_id: work.session_id,
      };
      setRows((all) =>
        work.replaces && work.edited
          ? editTurn(all, work.replaces, message)
          : work.replaces
            ? replaceTurn(all, work.replaces, message)
            : commitTurn(all, message),
      );
      setWorking(null);
      setFinished((last) => ({
        n: last.n + 1,
        session_id: work.session_id,
        text:
          work.model_response.answer ||
          work.model_response.reason ||
          work.model_response.error?.message ||
          "",
      }));
    },
    [clearTimers],
  );

  const runLiveTurn = useCallback(
    (
      initialWork: Working,
      requestParams: {
        session_id: string | null;
        business_id: string;
        branch_id: string | null;
        user_id: string;
        message: string;
        title?: string | null;
        language: "km" | "en";
        scope_label: string;
        exchange_rate: number;
        replaces_message_id?: string | null;
      },
      onSessionResolved?: (real_session_id: string) => void,
    ) => {
      clearTimers();
      busy.current = true;
      current.current = initialWork;
      setWorking(initialWork);

      const reqId = (counters.current.request += 1);
      activeRequestId.current = reqId;

      let resolvedTurn: {
        session_id: string;
        message_id: string;
        status: ChatStatus;
        model_response: ModelResponse;
        created_at: string;
      } | null = null;

      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      let streamed = "";
      void streamAdvisorTurn(
        {
          session_id: requestParams.session_id,
          business_id: requestParams.business_id,
          branch_id: requestParams.branch_id,
          message: requestParams.message,
          title: requestParams.title,
          language: requestParams.language,
          scope_label: requestParams.scope_label,
          exchange_rate: requestParams.exchange_rate,
          replaces_message_id: requestParams.replaces_message_id,
        },
        (text) => {
          if (activeRequestId.current !== reqId || !current.current) return;
          streamed += text;
          current.current = {
            ...current.current,
            steps_done: 2,
            model_response: { ...current.current.model_response, answer: streamed },
          };
          setWorking(current.current);
        },
        () => {
          if (activeRequestId.current !== reqId || !current.current) return;
          streamed = "";
          current.current = {
            ...current.current,
            model_response: { ...current.current.model_response, answer: "" },
          };
          setWorking(current.current);
        },
        () => {
          if (activeRequestId.current !== reqId || !current.current) return;
          current.current = { ...current.current, visual: true };
          setWorking(current.current);
        },
        controller.signal,
      ).then((res) => {
        if (activeRequestId.current !== reqId || !current.current) return;

        if (!res.ok && res.code === "RATE_LIMIT_EXCEEDED") {
          clearTimers();
          busy.current = false;
          const work = current.current;
          current.current = null;
          activeRequestId.current = null;
          setWorking(null);
          setRateLimited(true);
          setDrafts((all) => ({
            ...all,
            [work.is_first_turn ? NEW_DRAFT : work.session_id]: work.user_prompt,
          }));
          if (work.is_first_turn) {
            setRows((all) => removeSessionRow(all, work.session_id));
            setStarted(null);
          }
          return;
        }

        if (res.ok) {
          const realSessionId = res.data.session_id;
          const tempSessionId = initialWork.session_id;
          loadedSessions.current.add(realSessionId);

          if (tempSessionId !== realSessionId) {
            setRows((all) => ({
              chat_sessions: all.chat_sessions.map((s) =>
                s.session_id === tempSessionId ? { ...s, session_id: realSessionId } : s,
              ),
              chat_messages: all.chat_messages.map((m) =>
                m.session_id === tempSessionId ? { ...m, session_id: realSessionId } : m,
              ),
            }));
            if (current.current) {
              current.current = { ...current.current, session_id: realSessionId };
              setWorking(current.current);
            }
            setStarted((prev) => (prev === tempSessionId ? realSessionId : prev));
            setSavedAs((all) => ({ ...all, [tempSessionId]: realSessionId }));
            onSessionResolved?.(realSessionId);
          }

          resolvedTurn = {
            session_id: realSessionId,
            message_id: res.data.message_id,
            status: res.data.status,
            model_response: res.data.model_response,
            created_at: res.data.created_at,
          };
        } else {
          const work = current.current;
          clearTimers();
          busy.current = false;
          current.current = null;
          activeRequestId.current = null;
          setWorking(null);
          setDrafts((all) => ({ ...all, [work.is_first_turn ? NEW_DRAFT : work.session_id]: work.user_prompt }));
          if (work.is_first_turn) {
            setRows((all) => removeSessionRow(all, work.session_id));
            setStarted(null);
          }
          notify({ title: res.message || cards.error, tone: "error" });
          return;
        }

        if (resolvedTurn) {
          const nextWork: Working = {
            ...current.current,
            session_id: resolvedTurn.session_id,
            steps_done: 3,
            status: resolvedTurn.status,
            model_response: resolvedTurn.model_response,
          };
          finish(nextWork, resolvedTurn.message_id, resolvedTurn.created_at);
        }
      }).catch((error: unknown) => {
        if (activeRequestId.current !== reqId || !current.current) return;
        const work = current.current;
        clearTimers();
        busy.current = false;
        current.current = null;
        activeRequestId.current = null;
        setWorking(null);
        setDrafts((all) => ({ ...all, [work.is_first_turn ? NEW_DRAFT : work.session_id]: work.user_prompt }));
        if (work.is_first_turn) {
          setRows((all) => removeSessionRow(all, work.session_id));
          setStarted(null);
        }
        notify({ title: error instanceof Error ? error.message : cards.error, tone: "error" });
      });
    },
    [clearTimers, finish],
  );

  const ask = useCallback<Value["ask"]>(
    ({ session_id, prompt, viewer, rows: askRows, onSessionResolved }) => {
      if (busy.current || prompt.trim() === "") return null;
      setRateLimited(false);
      const first = session_id === null;
      const tempId = session_id ?? `${PENDING_SESSION_PREFIX}${(counters.current.session += 1)}`;
      const scope = branchScope({ role_name: viewer.role_name, branch_id: viewer.branch_id }, null);
      const ownBranch = scope.locked
        ? askRows.branches.find((b) => b.branch_id === scope.branch_id)
        : undefined;
      const scope_label = ownBranch ? ownBranch.branch_name : answer.allBranches;
      const nowIso = new Date().toISOString();
      const title = titleFromPrompt(prompt);

      if (first) {
        loadedSessions.current.add(tempId);
        setRows((all) =>
          createSession(all, {
            session_id: tempId,
            title,
            created_at: nowIso,
            last_message_at: null,
            user_id: viewer.user_id,
            business_id: askRows.business.business_id,
          }),
        );
        setStarted(tempId);
      }

      setDrafts((all) => ({ ...all, [first ? NEW_DRAFT : tempId]: "" }));

      const pendingResponse = makePendingModelResponse({
        business_id: askRows.business.business_id,
        branch_id: scope.branch_id,
        scope_label,
        exchange_rate: askRows.business.exchange_rate,
      });

      runLiveTurn(
        {
          session_id: tempId,
          is_first_turn: first,
          user_prompt: prompt,
          replaces: null,
          phase: "steps",
          steps_done: 0,
          words_shown: 0,
          status: "ANSWERED",
          model_response: pendingResponse,
        },
        {
          session_id: first ? null : session_id,
          business_id: askRows.business.business_id,
          branch_id: scope.branch_id,
          user_id: viewer.user_id,
          message: prompt,
          title: first ? title : null,
          language: viewer.language === "km" ? "km" : "en",
          scope_label,
          exchange_rate: askRows.business.exchange_rate,
        },
        onSessionResolved,
      );

      return tempId;
    },
    [runLiveTurn],
  );

  const retry = useCallback<Value["retry"]>(
    ({ message_id, viewer, rows: askRows }) => {
      const message = rows.chat_messages.find((row) => row.message_id === message_id);
      if (busy.current || !message) return false;
      setRateLimited(false);
      const scope = branchScope({ role_name: viewer.role_name, branch_id: viewer.branch_id }, null);
      const ownBranch = scope.locked
        ? askRows.branches.find((b) => b.branch_id === scope.branch_id)
        : undefined;
      const scope_label = ownBranch ? ownBranch.branch_name : answer.allBranches;

      const pendingResponse = makePendingModelResponse({
        business_id: askRows.business.business_id,
        branch_id: scope.branch_id,
        scope_label,
        exchange_rate: askRows.business.exchange_rate,
      });

      runLiveTurn(
        {
          session_id: message.session_id,
          is_first_turn: false,
          user_prompt: message.user_prompt,
          replaces: message_id,
          phase: "steps",
          steps_done: 0,
          words_shown: 0,
          status: "ANSWERED",
          model_response: pendingResponse,
        },
        {
          session_id: message.session_id.startsWith("pending-session-") ? null : message.session_id,
          business_id: askRows.business.business_id,
          branch_id: scope.branch_id,
          user_id: viewer.user_id,
          message: message.user_prompt,
          language: viewer.language === "km" ? "km" : "en",
          scope_label,
          exchange_rate: askRows.business.exchange_rate,
        },
      );
      return true;
    },
    [rows.chat_messages, runLiveTurn],
  );

  const edit = useCallback<Value["edit"]>(
    ({ message_id, prompt, viewer, rows: askRows }) => {
      const message = rows.chat_messages.find((row) => row.message_id === message_id);
      const text = prompt.trim();
      if (busy.current || !message || !isSavedMessage(message_id) || text === "") return false;
      setRateLimited(false);
      const scope = branchScope({ role_name: viewer.role_name, branch_id: viewer.branch_id }, null);
      const ownBranch = scope.locked
        ? askRows.branches.find((b) => b.branch_id === scope.branch_id)
        : undefined;
      const scope_label = ownBranch ? ownBranch.branch_name : answer.allBranches;

      runLiveTurn(
        {
          session_id: message.session_id,
          is_first_turn: false,
          user_prompt: text,
          replaces: message_id,
          edited: true,
          phase: "steps",
          steps_done: 0,
          words_shown: 0,
          status: "ANSWERED",
          model_response: makePendingModelResponse({
            business_id: askRows.business.business_id,
            branch_id: scope.branch_id,
            scope_label,
            exchange_rate: askRows.business.exchange_rate,
          }),
        },
        {
          session_id: message.session_id,
          business_id: askRows.business.business_id,
          branch_id: scope.branch_id,
          user_id: viewer.user_id,
          message: text,
          language: viewer.language === "km" ? "km" : "en",
          scope_label,
          exchange_rate: askRows.business.exchange_rate,
          replaces_message_id: message_id,
        },
      );
      return true;
    },
    [rows.chat_messages, runLiveTurn],
  );

  const stop = useCallback<Value["stop"]>(() => {
    const work = current.current;
    if (!work) return null;
    abort.current?.abort();
    clearTimers();
    busy.current = false;
    current.current = null;
    activeRequestId.current = null;
    setWorking(null);
    setDrafts((all) => ({
      ...all,
      [work.is_first_turn ? NEW_DRAFT : work.session_id]: work.user_prompt,
    }));
    if (work.is_first_turn) {
      setRows((all) => removeSessionRow(all, work.session_id));
      setStarted(null);
    }
    return { first_turn: work.is_first_turn };
  }, [clearTimers]);

  // Rename and delete change the list at once, then save to the AI service. A failure puts the list
  // back and says so. A service without these routes yet (SESSION_EDIT_NOT_DEPLOYED) keeps the change
  // in this browser only, as before; a pending session is not on the service yet, so it stays local.
  const remove = useCallback(
    (session_id: string) => {
      const before = rows.chat_sessions.find((session) => session.session_id === session_id);
      if (current.current?.session_id === session_id) {
        abort.current?.abort();
        clearTimers();
        busy.current = false;
        current.current = null;
        activeRequestId.current = null;
        setWorking(null);
      }
      setRows((all) => removeSessionRow(all, session_id));
      if (!before || isPendingSession(session_id)) return;
      void deleteAdvisorSessionAction({ session_id }).then((res) => {
        if (res.ok || res.code === SESSION_EDIT_NOT_DEPLOYED) return;
        loadedSessions.current.delete(session_id); // its messages load again when it is opened
        setRows((all) => restoreSession(all, before));
        notify({ title: removeText.failed, tone: "error" });
      });
    },
    [clearTimers, rows.chat_sessions],
  );

  const rename = useCallback(
    (session_id: string, title: string) => {
      const before = rows.chat_sessions.find((session) => session.session_id === session_id);
      setRows((all) => renameSessionRow(all, session_id, title));
      if (!before || isPendingSession(session_id)) return;
      void renameAdvisorSessionAction({ session_id, title }).then((res) => {
        if (!res.ok && res.code === SESSION_EDIT_NOT_DEPLOYED) return;
        // Only while the row still shows this rename: a later rename wins
        const stillShown = (all: AdvisorRows) => all.chat_sessions.some((session) => session.session_id === session_id && session.title === title);
        if (res.ok) {
          setRows((all) => (stillShown(all) ? renameSessionRow(all, session_id, res.data.title ?? title) : all));
          return;
        }
        setRows((all) => (stillShown(all) ? renameSessionRow(all, session_id, before.title ?? null) : all));
        notify({ title: renameText.failed, tone: "error" });
      });
    },
    [rows.chat_sessions],
  );
  const clearStarted = useCallback(() => setStarted(null), []);
  const clearRateLimited = useCallback(() => setRateLimited(false), []);

  const value = useMemo(
    () => ({
      rows,
      status,
      errorMessage,
      reloadSessions,
      ensureSessionMessages,
      isSessionLoading,
      resolveSession,
      rateLimited,
      clearRateLimited,
      drafts,
      setDraft,
      working,
      ask,
      retry,
      edit,
      stop,
      rename,
      remove,
      started,
      clearStarted,
      finished,
    }),
    [
      rows,
      status,
      errorMessage,
      reloadSessions,
      ensureSessionMessages,
      isSessionLoading,
      resolveSession,
      rateLimited,
      clearRateLimited,
      drafts,
      setDraft,
      working,
      ask,
      retry,
      edit,
      stop,
      rename,
      remove,
      started,
      clearStarted,
      finished,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAdvisorRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useAdvisorRows needs the AdvisorRowsProvider of the (app) layout");
  return value;
}
