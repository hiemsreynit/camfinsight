"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

export type NavCounts = { bank_accounts: number | null; uncategorised: number | null };

type Value = { counts: NavCounts; setCounts: (counts: NavCounts) => void };

const Context = createContext<Value | null>(null);

export function NavCountsProvider({ children }: { children: React.ReactNode }) {
  const [counts, set] = useState<NavCounts>({ bank_accounts: null, uncategorised: null });
  // Keeps the same object when nothing changed, so filling it on every navigation doesn't render the shell again
  const setCounts = useCallback((next: NavCounts) => set((current) => (current.bank_accounts === next.bank_accounts && current.uncategorised === next.uncategorised ? current : next)), []);
  const value = useMemo(() => ({ counts, setCounts }), [counts, setCounts]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useNavCounts(): NavCounts {
  return useContext(Context)?.counts ?? { bank_accounts: null, uncategorised: null };
}

export function useSetNavCounts(): (counts: NavCounts) => void {
  const value = useContext(Context);
  if (!value) throw new Error("useSetNavCounts needs the NavCountsProvider of the (app) layout");
  return value.setCounts;
}
