"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { LoadState } from "@/components/shared/screen-load";
import type { Branch } from "@/lib/types/business-and-branches";
import { loadStoresAction } from "./actions";
import type { IntegrationRows } from "./integration-rows";

type Value = {
  rows: IntegrationRows;
  /** Applies one of the pure actions of integration-rows.ts */
  update: (change: (rows: IntegrationRows) => IntegrationRows) => void;
  /** True when rows are loaded for an authenticated session. */
  backend: boolean;
  branches: Branch[];
  /** The stores' load; only starts once a Shopify screen asks, because a manager may not call it */
  load: LoadState;
  ensureLoaded: () => void;
  /** Loads again, with the skeleton */
  reload: () => void;
  /** Reads the stores again, with no skeleton */
  refresh: () => Promise<void>;
};

/** How often the screens re-read while something runs in the background */
const RUNNING_POLL_MS = 3000;
const EMPTY: IntegrationRows = { integrations: [], records: [] };

const Context = createContext<Value | null>(null);

export function IntegrationRowsProvider({ children }: { children: React.ReactNode }) {
  // Shopify screens always read and write through the connected integration API.
  const backend = true;
  const [rows, setRows] = useState<IntegrationRows>(EMPTY);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [load, setLoad] = useState<LoadState>("loading");
  const started = useRef(false);
  const update = useCallback((change: (rows: IntegrationRows) => IntegrationRows) => setRows(change), []);

  const read = useCallback(async () => {
    const answer = await loadStoresAction();
    if (answer.ok) {
      setRows((current) => ({ ...current, integrations: answer.data.integrations }));
      setBranches(answer.data.branches);
    }
    return answer.ok;
  }, []);
  const reload = useCallback(() => {
    setLoad("loading");
    void read().then((ok) => setLoad(ok ? "ready" : "error"));
  }, [read]);
  const ensureLoaded = useCallback(() => {
    if (started.current) return;
    started.current = true;
    reload();
  }, [reload]);
  const refresh = useCallback(async () => {
    await read();
  }, [read]);

  // A sync or an import finishes asynchronously, so its card has to find out.
  const running =
    backend &&
    rows.integrations.some(
      (row) =>
        row.status === "SYNCING" ||
        row.inventory_import_status === "FIRST_RUNNING" ||
        row.inventory_import_status === "RUNNING" ||
        row.customer_import_status === "RUNNING",
    );
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void read(), RUNNING_POLL_MS);
    return () => clearInterval(timer);
  }, [running, read]);

  const value = useMemo(
    () => ({ rows, update, backend, branches, load, ensureLoaded, reload, refresh }),
    [rows, update, backend, branches, load, ensureLoaded, reload, refresh],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Branches returned by the integrations service. */
export function useStoreBranches(): Branch[] {
  const { branches } = useIntegrationRows();
  return branches;
}

export function useIntegrationRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useIntegrationRows needs the IntegrationRowsProvider of the (app) layout");
  return value;
}
