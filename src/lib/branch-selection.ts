import { useSyncExternalStore } from "react";
export const BRANCH_KEY = "selected_branch";

export type Selection = { /** Null is All branches */ branch_id: string | null; /** Always USD: the display currency has no control */ currency: "USD" };

const DEFAULT: Selection = { branch_id: null, currency: "USD" };

let fallback: Selection = DEFAULT;
let cached: Selection = DEFAULT;
const listeners = new Set<() => void>();

function read(): Selection {
  let branch: string | null;
  try {
    branch = sessionStorage.getItem(BRANCH_KEY);
  } catch {
    return fallback;
  }
  const next: Selection = { branch_id: branch === null || branch === "" ? null : branch, currency: "USD" };
  // The same object while nothing changed: `useSyncExternalStore` compares snapshots by identity
  if (next.branch_id === cached.branch_id) return cached;
  cached = next;
  return cached;
}

function write(next: Selection) {
  fallback = next;
  try {
    if (next.branch_id === null) sessionStorage.removeItem(BRANCH_KEY);
    else sessionStorage.setItem(BRANCH_KEY, next.branch_id);
  } catch {
    // Storage blocked: the choice lasts until the page is reloaded
  }
  listeners.forEach((notify) => notify());
}

/** The selection now, for an event handler */
export const readSelection = (): Selection => read();

const branchListeners = new Set<(branch_id: string | null) => void>();

export function onBranchChange(listener: (branch_id: string | null) => void): () => void {
  branchListeners.add(listener);
  return () => {
    branchListeners.delete(listener);
  };
}

export function setSelectedBranch(branch_id: string | null) {
  const changed = read().branch_id !== branch_id;
  write({ ...read(), branch_id });
  if (changed) branchListeners.forEach((listener) => listener(branch_id));
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** The default on the server and while hydrating; afterwards the tab's choice */
export function useSelection(): Selection {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}
