"use client";

import { createContext, useCallback, useContext } from "react";
import type { FinanceRows } from "@/lib/finance-rows";
import type { Answer, Caller } from "./financial-service";
import { useFinanceCall, type CallOptions } from "./use-finance-call";

const RecordReload = createContext<() => void>(() => {});
export const RecordReloadProvider = RecordReload.Provider;

export function useLineCall() {
  const { run: base, isPending, pending } = useFinanceCall();
  const reload = useContext(RecordReload);
  const run = useCallback(
    <T,>(key: string, call: (rows: FinanceRows, caller: Caller) => Answer<T>, options: CallOptions<T> = {}) =>
      base(key, call, {
        ...options,
        onError: (answer) => {
          if (answer.code === "STALE_RECORD") reload();
          return options.onError?.(answer);
        },
      }),
    [base, reload],
  );
  return { run, isPending, pending };
}
