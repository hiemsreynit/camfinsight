"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { createEmptyFinanceRows, type FinanceRows } from "@/lib/finance-rows";

const EMPTY_FINANCE_ROWS: FinanceRows = createEmptyFinanceRows();

type Value = {
  rows: FinanceRows;
  /** Applies one of the pure actions of src/lib/finance-rows.ts; two in a row each see the other's result */
  update: (change: (rows: FinanceRows) => FinanceRows) => void;
  /** The latest rows, even before the next render: a call that answers later reads these */
  current: () => FinanceRows;
  now: () => string;
};

const Context = createContext<Value | null>(null);

export function FinanceRowsProvider({ children }: { children: React.ReactNode }) {
  const [rows, setRows] = useState<FinanceRows>(EMPTY_FINANCE_ROWS);
  const latest = useRef<FinanceRows>(EMPTY_FINANCE_ROWS);
  const update = useCallback((change: (rows: FinanceRows) => FinanceRows) => {
    latest.current = change(latest.current);
    setRows(latest.current);
  }, []);
  const current = useCallback(() => latest.current, []);
  const now = useCallback(() => new Date().toISOString(), []);
  const value = useMemo(() => ({ rows, update, current, now }), [rows, update, current, now]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useFinanceRows(): Value {
  const value = useContext(Context);
  if (!value) throw new Error("useFinanceRows needs the FinanceRowsProvider of the (app) layout");
  return value;
}
