"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const SEARCH_DEBOUNCE_MS = 300;

/**
 * The query a filter change wrote to the address bar. The write is native (not `router.replace`, and not Next's
 * synced `history.replaceState`): both make Next fetch the route from the server again, which refreshes the page
 * and lags the list. `base` is what the router's own query was at the time, so a real navigation (a link, back,
 * forward) makes the router's query differ and drops this.
 */
type Written = { path: string; base: string; query: string };
let written: Written | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = () => written;
const serverSnapshot = () => null;

/**
 * Next's own navigations (a link to the page already open, back, forward) change the address bar without the
 * router's query changing, so the write above would outlive them. Any such change drops it.
 */
let watching = false;
function watchNavigation() {
  if (watching) return;
  watching = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (this: History, ...args: Parameters<History[typeof method]>) {
      const result = original.apply(this, args);
      if (written !== null && window.location.search.slice(1) !== written.query) {
        written = null;
        listeners.forEach((listener) => listener());
      }
      return result;
    };
  }
  window.addEventListener("popstate", () => {
    if (written === null) return;
    written = null;
    listeners.forEach((listener) => listener());
  });
}

export function useView() {
  const pathname = usePathname();
  const routerParams = useSearchParams();
  const routerQuery = routerParams.toString();
  const mine = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  // Still in the address bar and still on the router's own query: nothing has navigated since the write
  const live = mine !== null && mine.path === pathname && mine.base === routerQuery && (typeof window === "undefined" || window.location.search.slice(1) === mine.query);
  const query = live ? mine.query : routerQuery;
  const params = useMemo(() => new URLSearchParams(query), [query]);

  useEffect(watchNavigation, []);

  const latest = useRef({ query, base: routerQuery, pathname });
  useEffect(() => {
    latest.current = { query, base: routerQuery, pathname };
  });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A search typed and not yet written: the next change writes it with itself, so it is never lost
  const pendingSearch = useRef<string | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Sets (a string) or drops (null or "") parameters; `page` goes back to 1 unless it is among the changes */
  const set = useCallback((changes: Record<string, string | null>) => {
    const { query: current, base, pathname: path } = latest.current;
    clearTimeout(timer.current);
    const all = pendingSearch.current === null ? changes : { q: pendingSearch.current.trim() === "" ? null : pendingSearch.current, ...changes };
    pendingSearch.current = null;
    const next = new URLSearchParams(current);
    for (const [key, value] of Object.entries(all)) {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    }
    if (!("page" in changes)) next.delete("page");
    const nextQuery = next.toString();
    latest.current = { query: nextQuery, base, pathname: path };
    written = { path, base, query: nextQuery };
    History.prototype.replaceState.call(window.history, window.history.state, "", nextQuery ? `${path}?${nextQuery}` : path);
    listeners.forEach((listener) => listener());
  }, []);

  /** The search text, written to `q` after the pause (any earlier write is dropped) */
  const setSearch = useCallback(
    (text: string) => {
      clearTimeout(timer.current);
      pendingSearch.current = text;
      timer.current = setTimeout(() => set({}), SEARCH_DEBOUNCE_MS);
    },
    [set],
  );

  /** Page 1 is the absence of `page` */
  const setPage = useCallback((page: number) => set({ page: page <= 1 ? null : String(page) }), [set]);

  return { params, set, setSearch, setPage };
}
