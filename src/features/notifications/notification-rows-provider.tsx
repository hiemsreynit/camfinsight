"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { notify } from "@/components/shared/toaster";
import { useSessionUser } from "@/lib/session/session-user";
import type { LoadState } from "@/components/shared/screen-load";
import { READ_ALL, type NotificationRows } from "./notification-rows";
import {
  listNotificationsAction,
  markNotificationReadAction,
  markNotificationUnreadAction,
  markAllNotificationsReadAction,
  getUnreadCountAction,
} from "./actions";

/** A backend operation with optional success/failure callbacks. */
export type Call = {
  /** A control that waits without a row, such as Mark all as read or Save (disabled while it waits) */
  key?: string;
  /** The notifications to read or unread */
  ids?: readonly string[];
  /** The state the ids are heading to */
  is_read?: boolean;
  fails?: boolean;
  failure_text?: string;
  onAnswered?: () => void | Promise<void>;
  onFailed?: () => void;
};

type Value = {
  rows: NotificationRows;
  load: LoadState;
  unreadCount: number | null;
  /** Applies one of the pure actions of notification-rows.ts */
  update: (change: (rows: NotificationRows) => NotificationRows) => void;
  /** The ids in flight and what they are heading to */
  overlay: Record<string, boolean>;
  /** Whether a row or a control is waiting for its answer */
  isWaiting: (key: string) => boolean;
  run: (call: Call) => void;
  retried: boolean;
  markRetried: () => void;
  reload: () => Promise<void>;
  failLoad: () => void;
};

const Context = createContext<Value | null>(null);
const EMPTY_OVERLAY: Record<string, boolean> = {};

export function NotificationRowsProvider({ children }: { children: React.ReactNode }) {
  const session = useSessionUser();
  const backend = session !== null;
  const [rows, setRows] = useState<NotificationRows>(() => ({
    notifications: [],
    many_rows: [],
    notification_preferences: {},
  }));
  const [load, setLoad] = useState<LoadState>(backend ? "loading" : "error");
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const overlay = EMPTY_OVERLAY;
  const [waiting, setWaiting] = useState<Record<string, true>>({});
  const [retried, setRetried] = useState(false);
  // The latest keys in flight, read by `run` so a second press on the same id does nothing
  const inFlight = useRef<Set<string>>(new Set());

  const update = useCallback((change: (rows: NotificationRows) => NotificationRows) => setRows(change), []);
  const markRetried = useCallback(() => {
    setRetried(true);
    setLoad("loading");
  }, []);
  const failLoad = useCallback(() => setLoad("error"), []);

  const reload = useCallback(async () => {
    if (!backend) {
      return;
    }
    const [res, unread] = await Promise.all([listNotificationsAction(), getUnreadCountAction()]);
    if (res.ok && unread.ok) {
      setRows((current) => ({ ...current, notifications: res.data.notifications }));
      setUnreadCount(unread.data);
      setLoad("ready");
    } else {
      setUnreadCount(null);
      setLoad("error");
    }
  }, [backend]);

  useEffect(() => {
    void Promise.resolve().then(reload).catch(() => setLoad("error"));
  }, [reload]);

  const run = useCallback((call: Call) => {
    const ids = (call.ids ?? []).filter((id) => !inFlight.current.has(id));
    const key = call.key && !inFlight.current.has(call.key) ? call.key : undefined;
    // A press on something already waiting does nothing
    if ((call.ids?.length ?? 0) > 0 && ids.length === 0 && !call.key) return;
    if (call.key && key === undefined) return;
    const held = key ? [...ids, key] : ids;
    for (const id of held) inFlight.current.add(id);
    setWaiting((current) => ({ ...current, ...Object.fromEntries(held.map((id) => [id, true as const])) }));

    void (async () => {
      try {
        if (!backend || call.fails) throw new Error("Notifications are unavailable while the backend request is failing.");
        if (call.key === READ_ALL) {
          const result = await markAllNotificationsReadAction();
          if (!result.ok) throw new Error(result.message);
        } else if (call.is_read !== undefined && ids.length > 0) {
          const results = await Promise.all(ids.map((id) =>
            call.is_read ? markNotificationReadAction(id) : markNotificationUnreadAction(id),
          ));
          const failed = results.find((result) => !result.ok);
          if (failed && !failed.ok) throw new Error(failed.message);
        }
        await call.onAnswered?.();
        if (call.key === READ_ALL || call.is_read !== undefined) await reload();
      } catch (error) {
        notify({ title: call.failure_text ?? (error instanceof Error ? error.message : "Notification update failed."), tone: "error" });
        call.onFailed?.();
      } finally {
        for (const id of held) inFlight.current.delete(id);
        setWaiting((current) => {
          const next = { ...current };
          for (const id of held) delete next[id];
          return next;
        });
      }
    })();
  }, [backend, reload]);

  const isWaiting = useCallback((key: string) => key in waiting, [waiting]);
  const value = useMemo(
    () => ({ rows, load, unreadCount, update, overlay, isWaiting, run, retried, markRetried, reload, failLoad }),
    [rows, load, unreadCount, update, overlay, isWaiting, run, retried, markRetried, reload, failLoad],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useNotificationRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useNotificationRows needs the NotificationRowsProvider of the (app) layout");
  return value;
}
