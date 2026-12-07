"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useSetNavCounts } from "@/components/layout/nav-counts";
import { useViewer } from "@/components/layout/use-viewer";
import type { LoadState } from "@/components/shared/screen-load";
import { canAccess } from "@/lib/permissions";
import { useSessionUser } from "@/lib/session/session-user";
import type { Currency } from "@/lib/types/financial-accounts";
import { loadBankingDataAction } from "./actions";
import type { BankingRows } from "./banking-rows";
import { buildEnv } from "./env";
import { getCounts } from "./banking-service";

const EMPTY_ROWS: BankingRows = {
  accounts: [],
  transactions: [],
  categories: [],
  rules: [],
  imports: [],
  lines: [],
  reconciliations: [],
  rule_saved_line_ids: [],
};

type Value = {
  rows: BankingRows;
  /** Applies one of the pure actions of banking-rows.ts */
  update: (change: (rows: BankingRows) => BankingRows) => void;
  /** True when authenticated with a backend session */
  backend: boolean;
  /** Backend loading state ("loading" | "ready" | "error") */
  load: LoadState;
  /** HTTP status code if the initial backend load failed */
  loadStatus: number | null;
  ensureLoaded: () => void;
  reload: () => void;
  refresh: () => Promise<boolean>;
  /** The branch the owner's switcher is on; null is All branches. It survives navigation and resets on reload. */
  branch: string | null;
  setBranch: (branch: string | null) => void;
  followed: string | null;
  follow: (id: string, branch_id: string | null) => void;
  /** Forgets a followed record when its page closes, so opening it again follows it again */
  release: (id: string) => void;
  /** The display currency of totals and the chart: always USD, there is no toggle */
  display: Currency;
  keepUpload: (importId: string, file: File) => void;
  uploadOf: (importId: string) => File | undefined;
};

const Context = createContext<Value | null>(null);

export function BankingRowsProvider({ children }: { children: React.ReactNode }) {
  const sessionUser = useSessionUser();
  const backend = sessionUser !== null;
  const [rows, setRows] = useState<BankingRows>(EMPTY_ROWS);
  const [load, setLoad] = useState<LoadState>(backend ? "loading" : "ready");
  const [loadStatus, setLoadStatus] = useState<number | null>(null);
  const started = useRef(false);

  const [scope, setScope] = useState<{ branch: string | null; followed: string | null }>({ branch: null, followed: null });
  const branch = scope.branch;
  const setBranch = useCallback((next: string | null) => setScope((current) => (current.branch === next ? current : { ...current, branch: next })), []);
  const release = useCallback((id: string) => setScope((current) => (current.followed === id ? { ...current, followed: null } : current)), []);
  const follow = useCallback(
    (id: string, branch_id: string | null) => setScope((current) => (current.followed === id ? current : { branch: branch_id, followed: id })),
    [],
  );
  const display: Currency = "USD";
  const uploads = useRef(new Map<string, File>());
  const update = useCallback((change: (rows: BankingRows) => BankingRows) => setRows(change), []);
  const keepUpload = useCallback((importId: string, file: File) => void uploads.current.set(importId, file), []);
  const uploadOf = useCallback((importId: string) => uploads.current.get(importId), []);

  const { rows: shared } = useBusinessRows();
  const { update: updateFinance } = useFinanceRows();

  const read = useCallback(async () => {
    const authUser = sessionUser?.user;
    if (!authUser) {
      setLoadStatus(401);
      return false;
    }
    // The business id and rate come from BusinessRowsProvider, which loads what the user's role may read
    // (the business settings endpoint is owner-only, so calling it here stopped Banking for branch managers)
    if (!shared.business.business_id || !(shared.business.exchange_rate > 0)) {
      setLoadStatus(null);
      return false;
    }
    const answer = await loadBankingDataAction({
      businessId: shared.business.business_id,
      exchangeRate: shared.business.exchange_rate,
    });
    if (answer.ok) {
      setLoadStatus(200);
      const incoming = answer.data.bankingRows;
      const fin = answer.data.financeData;
      updateFinance((prev) => ({
        ...prev,
        accounts: fin.accounts,
        categories: fin.categories,
        rules: fin.rules,
        transactions: fin.transactions,
        reconciliations: fin.reconciliations,
        statement_lines: fin.statementLines,
      }));
      setRows((current) => {
        const prevAccMap = new Map(current.accounts.map((a) => [a.financial_account_id, a]));
        const mergedAccounts = incoming.accounts.map((acc) => {
          const prev = prevAccMap.get(acc.financial_account_id);
          if (!prev) return acc;
          return {
            ...acc,
            provider: prev.provider ?? acc.provider,
            account_number_last4: prev.account_number_last4 ?? acc.account_number_last4,
            opening_balance_date: prev.opening_balance_date || acc.opening_balance_date,
          };
        });
        return {
          ...current,
          accounts: mergedAccounts,
          transactions: incoming.transactions,
          categories: incoming.categories,
          rules: incoming.rules,
          imports: incoming.imports,
          lines: incoming.lines,
          reconciliations: incoming.reconciliations,
        };
      });

      return true;
    }
    setLoadStatus(answer.status);
    return false;
  }, [sessionUser, updateFinance, shared.business.business_id, shared.business.exchange_rate]);

  // Reading again what a screen already shows (after a save) happens behind it: only a screen with nothing yet, or one that failed, goes
  // back to its skeleton, so a click on a line doesn't blank the table and throw away where you were.
  const refresh = useCallback(async () => {
    setLoad((current) => (current === "ready" ? "ready" : "loading"));
    const ok = await read();
    setLoad((current) => (ok ? "ready" : current === "ready" ? "ready" : "error"));
    return ok;
  }, [read]);

  const reload = useCallback(() => { void refresh(); }, [refresh]);

  const ensureLoaded = useCallback(() => {
    if (started.current) return;
    started.current = true;
    reload();
  }, [reload]);

  useEffect(() => {
    if (backend) {
      ensureLoaded();
    }
  }, [backend, ensureLoaded]);

  const viewer = useViewer(null);
  const pathname = usePathname();
  const setCounts = useSetNavCounts();
  const user = viewer.user;
  useEffect(() => {
    if (user === null || !backend || load !== "ready") return;
    const env = buildEnv({ rows, shared, user, branch: canAccess(user, "banking_owner") ? branch : null });
    const answer = getCounts(env, { branch_id: branch });
    if (answer.body.data) setCounts({ bank_accounts: answer.body.data.active_accounts, uncategorised: answer.body.data.uncategorised_lines });
  }, [rows, shared, user, branch, pathname, setCounts, backend, load]);

  const value = useMemo(
    () => ({
      rows,
      update,
      backend,
      load,
      loadStatus,
      ensureLoaded,
      reload,
      refresh,
      branch,
      setBranch,
      followed: scope.followed,
      follow,
      release,
      display,
      keepUpload,
      uploadOf,
    }),
    [rows, update, backend, load, loadStatus, ensureLoaded, reload, refresh, branch, setBranch, scope.followed, follow, release, display, keepUpload, uploadOf],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useBankingRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useBankingRows needs the BankingRowsProvider of the (app) layout");
  return value;
}

export function useFollowScope(record: { id: string; branch_id: string | null } | null): { settled: boolean } {
  const { followed, follow, release } = useBankingRows();
  const viewer = useViewer(null);
  const owner = canAccess(viewer.user, "banking_owner");
  const id = record?.id ?? null;
  const branch_id = record?.branch_id ?? null;
  useEffect(() => {
    if (owner && id !== null && followed !== id) follow(id, branch_id);
  }, [owner, id, branch_id, followed, follow]);
  useEffect(() => {
    if (!owner || id === null) return;
    return () => release(id);
  }, [owner, id, release]);
  return { settled: !owner || (id !== null && followed === id) };
}
