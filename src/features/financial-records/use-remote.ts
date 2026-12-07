"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LoadState } from "@/components/shared/screen-load";
import type { ActionResult } from "./actions";

export type RemoteError = { code: string; status: number; message: string; data?: unknown };

export type Remote<T> = {
  state: LoadState;
  data: T | null;
  /** The last answer that was a success, kept while the next one loads: a list keeps its toolbar and old rows under a skeleton */
  stale: T | null;
  error: RemoteError | null;
  /** Reads again, showing the skeleton meanwhile */
  reload: () => void;
};

type Answer<T> = { key: string; data: T | null; error: RemoteError | null };

/**
 * One server-action read, keyed: it runs again when `key` changes or `reload` is called, and `state` is `loading` until
 * the answer for the current key is in (so an old answer is never shown for a new key). A failed or crashed call is
 * `error`, with the action's code, status and message.
 */
export function useRemote<T>(key: string, load: () => Promise<ActionResult<T>>, enabled = true): Remote<T> {
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<Answer<T> | null>(null);
  const [stale, setStale] = useState<T | null>(null);
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  const fullKey = `${key}#${attempt}`;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    latest
      .current()
      .then((result) => {
        if (!active) return;
        if (result.ok) setStale(result.data);
        setAnswer(result.ok ? { key: fullKey, data: result.data, error: null } : { key: fullKey, data: null, error: { code: result.code, status: result.status, message: result.message, data: result.data } });
      })
      .catch(() => {
        if (active) setAnswer({ key: fullKey, data: null, error: { code: "UNEXPECTED_ERROR", status: 0, message: "" } });
      });
    return () => {
      active = false;
    };
  }, [fullKey, enabled]);

  const reload = useCallback(() => setAttempt((count) => count + 1), []);
  const current = enabled && answer?.key === fullKey ? answer : null;
  return { state: current === null ? "loading" : current.error ? "error" : "ready", data: current?.data ?? null, stale, error: current?.error ?? null, reload };
}
