"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { notify } from "@/components/shared/toaster";
import { useSessionUser } from "@/lib/session/session-user";
import { useView } from "@/lib/use-view";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useBankingRows } from "@/features/banking/banking-rows-provider";
import type { FinanceRows } from "@/lib/finance-rows";
import { answers } from "./content";
import type { Answer, Caller } from "./financial-service";
import { useViewer } from "./use-viewer";

export type CallOptions<T> = {
  /** Runs when the answer is a success; its rows are applied first */
  onOk?: (answer: Answer<T>) => void;
  /** Runs for a failure; return `true` when handled, so no default toast shows */
  onError?: (answer: Answer<T>) => boolean | void;
  /** Set false for operations that do not mutate banking data. */
  refreshBanking?: boolean;
};

export function useFinanceCall() {
  const router = useRouter();
  const view = useView();
  const viewer = useViewer(null);
  const backend = useSessionUser() !== null;
  const { update, current, now } = useFinanceRows();
  const { rows: businessRows } = useBusinessRows();
  const { refresh: refreshBanking } = useBankingRows();
  const [busy, setBusy] = useState<Record<string, true>>({});
  const inFlight = useRef(new Set<string>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const latest = useRef({ view, viewer, backend, businessRows });
  useEffect(() => {
    latest.current = { view, viewer, backend, businessRows };
  });

  useEffect(() => {
    const pending = timers.current;
    const flying = inFlight.current;
    return () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
      flying.clear();
      setBusy({});
    };
  }, []);

  const clearKey = useCallback((key: string) => {
    inFlight.current.delete(key);
    setBusy((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const run = useCallback(
    <T,>(key: string, call: (rows: FinanceRows, caller: Caller) => Answer<T>, options: CallOptions<T> = {}) => {
      const user = latest.current.viewer.user;
      if (user === null || inFlight.current.has(key)) return;
      inFlight.current.add(key);
      setBusy((prev) => ({ ...prev, [key]: true }));

      let answer: Answer<T>;
      try {
        answer = call(current(), {
          user,
          now: now(),
          business_id: latest.current.businessRows.business.business_id,
          exchange_rate: latest.current.businessRows.business.exchange_rate,
        });
      } catch (error) {
        clearKey(key);
        notify({ title: error instanceof Error ? error.message : answers.saveFailed, tone: "error" });
        return;
      }
      if (answer.success && answer.remote) {
        void answer
          .remote()
          .then(async (outcome) => {
            clearKey(key);
            if (!outcome.ok) {
              if (outcome.status === 401) {
                router.replace("/sign-in");
                return;
              }
              const errAnswer: Answer<T> = {
                status: outcome.status,
                success: false,
                code: outcome.code,
                message: outcome.message,
                data: null,
                timestamp: new Date().toISOString(),
                rows: current(),
              };
              if (options.onError?.(errAnswer) === true) return;
              notify({ title: outcome.message || answers.saveFailed, tone: "error" });
              return;
            }
            // A remote success without a canonical row update must not persist
            // the optimistic/in-memory calculation as though it came from the API.
            const nextRows = outcome.rows ? outcome.rows(answer.rows) : current();
            if (outcome.rows) update(() => nextRows);
            if (options.refreshBanking !== false && !(await refreshBanking())) {
              notify({ title: answers.saveFailed, text: "The operation succeeded, but updated banking records could not be reloaded.", tone: "error" });
              return;
            }
            const finalAnswer: Answer<T> =
              outcome.data !== undefined
                ? { ...answer, data: outcome.data, rows: nextRows }
                : { ...answer, rows: nextRows };
            options.onOk?.(finalAnswer);
          })
          .catch(() => {
            clearKey(key);
            notify({ title: answers.saveFailed, text: answers.saveFailedText, tone: "error" });
          });
        return;
      }

      if (answer.success) {
        clearKey(key);
        notify({ title: "This financial operation is not available through the connected backend.", tone: "error" });
        return;
      }

      clearKey(key);
      if (answer.status === 401) {
        router.replace("/sign-in");
        return;
      }
      if (options.onError?.(answer) === true) return;
      if (answer.code === "STALE_RECORD") notify({ title: answers.stale, text: answers.staleText, tone: "error" });
      else if (answer.code === "PERIOD_LOCKED") notify({ title: answers.locked, text: answers.lockedText, tone: "error" });
      else if (answer.status === 404) notify({ title: answers.notFound, tone: "error" });
      else if (answer.status >= 500) notify({ title: answers.saveFailed, text: answers.saveFailedText, tone: "error" });
    },
    [clearKey, current, now, refreshBanking, router, update],
  );

  const isPending = useCallback((key: string) => key in busy, [busy]);
  return { run, isPending, pending: Object.keys(busy).length > 0 };
}
