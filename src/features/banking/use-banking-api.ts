"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useViewer } from "@/components/layout/use-viewer";
import { notify } from "@/components/shared/toaster";
import type { LoadState } from "@/components/shared/screen-load";
import { canAccess } from "@/lib/permissions";
import { useBankingRows } from "./banking-rows-provider";
import { buildEnv } from "./env";
import type { Env, Result } from "./banking-env";

export function useBankingEnv() {
  const viewer = useViewer(null);
  const { rows: shared } = useBusinessRows();
  const { rows, branch, display, backend } = useBankingRows();
  const user = viewer.user;
  const env: Env | null = user && backend ? buildEnv({ rows, shared, user }) : null;
  return { env, backend, owner: canAccess(user, "banking_owner"), ready: env !== null, user, branch, display };
}

export type Read<T> = {
  state: LoadState;
  result: Result<T | null> | null;
  retry: () => void;
  env: Env | null;
};

export function useBankingRead<T>(fn: (env: Env) => Result<T | null>): Read<T> {
  const router = useRouter();
  const { env } = useBankingEnv();
  const { backend, load: serviceLoad, loadStatus, ensureLoaded, reload } = useBankingRows();

  useEffect(() => {
    if (backend) ensureLoaded();
  }, [backend, ensureLoaded]);

  const result = env ? fn(env) : null;
  const signedOut = result?.status === 401 || (backend && loadStatus === 401);
  useEffect(() => {
    if (signedOut) router.replace("/sign-in");
  }, [signedOut, router]);

  const baseState: LoadState = backend ? serviceLoad : "error";
  const state: LoadState =
    env === null || signedOut
      ? backend ? "loading" : "error"
      : baseState === "ready" && result?.status === 500
        ? "error"
        : baseState;

  const retry = useCallback(() => {
    if (backend) {
      reload();
      return;
    }
    notify({ title: "Banking requires an authenticated backend session.", tone: "error" });
  }, [backend, reload]);

  return { state, result, retry, env };
}

export type Handlers<T> = {
  onOk?: (result: Result<T>) => void;
  /** Any non-2xx answer except the 401 (which leaves for /sign-in) */
  onError?: (result: Result<T>) => void;
  /** false: the change is already on screen from what the call returned, so the banking data is not read again behind it. Default true */
  refresh?: boolean;
};

export function useBankingMutation() {
  const router = useRouter();
  const { backend, refresh, update } = useBankingRows();
  const latest = useBankingEnv();
  const envRef = useRef(latest);
  useEffect(() => {
    envRef.current = latest;
  });
  const [calling, setCalling] = useState(false);
  const pending = calling;

  const call = useCallback(
    <T,>(fn: (env: Env) => Result<T>, handlers: Handlers<T> = {}) => {
      if (pending) return;
      const { env } = envRef.current;
      if (!env) return;

      if (!backend) {
        notify({ title: "Banking requires an authenticated backend session.", tone: "error" });
        return;
      }

        const result = fn(env);
        if (result.status === 401) {
          router.replace("/sign-in");
          return;
        }
        if (result.status >= 200 && result.status < 300 && !result.remote) {
          notify({ title: "This banking operation is not available through the connected backend.", tone: "error" });
          return;
        }
        if (result.status < 200 || result.status >= 300) {
          if (handlers.onError) handlers.onError(result);
          else notify({ title: result.body.message, tone: "error" });
          return;
        }

        setCalling(true);
        void result
          .remote!()
          .then((outcome) => {
            setCalling(false);
            if (!outcome.ok) {
              if (outcome.status === 401) {
                router.replace("/sign-in");
                return;
              }
              const errResult: Result<T> = {
                status: outcome.status,
                body: {
                  success: false,
                  code: outcome.code,
                  message: outcome.message,
                  data: null,
                  timestamp: new Date().toISOString(),
                },
              };
              if (handlers.onError) handlers.onError(errResult);
              else notify({ title: outcome.message, tone: "error" });
              return;
            }
            // Show the change at once: the rows this action already worked out (or the backend's own change).
            // The full reload below takes a few seconds and only corrects anything the server did differently.
            const applied = result.rows;
            if (outcome.rows) update(outcome.rows);
            else if (applied) update(() => applied);
            const okResult: Result<T> = {
              ...result,
              rows: undefined,
              remote: undefined,
              // A remote that returns no data of its own (e.g. a line save) keeps the result worked out locally
              body: { ...result.body, data: (outcome.data ?? result.body.data ?? null) as T },
            };
            handlers.onOk?.(okResult);
            // A line edited in a list stays exactly as it is: reading everything again would redraw the page under the user
            if (handlers.refresh === false && (outcome.rows || applied)) return;
            void refresh();
          })
          .catch(() => {
            setCalling(false);
            notify({ title: "The service could not be reached", tone: "error" });
          });
        return;
    },
    [pending, backend, refresh, update, router],
  );
  return { pending, call };
}

export function useBankingCall() {
  const router = useRouter();
  const latest = useBankingEnv();
  const ref = useRef(latest);
  useEffect(() => {
    ref.current = latest;
  });
  return useCallback(
    <T,>(fn: (env: Env) => Result<T>): Result<T> | null => {
      const { env } = ref.current;
      if (!env) return null;
      const result = fn(env);
      if (result.status === 401) {
        router.replace("/sign-in");
        return null;
      }
      return result;
    },
    [router],
  );
}
