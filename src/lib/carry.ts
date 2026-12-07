import { useSyncExternalStore } from "react";

const KEY = "auth_carry";

export type CarryNotice = "ACCOUNT_CREATED" | "EMAIL_NOT_VERIFIED" | "ACCOUNT_CREATED_NO_MAIL" | "BUSINESS_DELETION_SCHEDULED";

export type Carry = { email: string; notice?: CarryNotice };

let documentChecked = false;

function applyDocumentLoadRule() {
  if (documentChecked) return;
  documentChecked = true;
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (entry?.type === "navigate") clearCarry();
}

function readRaw(): string | null {
  try {
    applyDocumentLoadRule();
    return sessionStorage.getItem(KEY);
  } catch {
    return null; // storage blocked: nothing is carried
  }
}

function parse(raw: string | null): Carry | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Carry;
    return typeof value.email === "string" ? value : null;
  } catch {
    return null;
  }
}

export function readCarry(): Carry | null {
  return parse(readRaw());
}

export function writeCarry(carry: Carry) {
  try {
    applyDocumentLoadRule();
    sessionStorage.setItem(KEY, JSON.stringify(carry));
  } catch {
    // Storage blocked: the next screen starts empty
  }
}

/** Keeps the email, removes the notice (it has been shown) */
export function dropNotice() {
  const carry = readCarry();
  if (carry?.notice) writeCarry({ email: carry.email });
}

export function clearCarry() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear
  }
}

const subscribe = () => () => {};

export function useCarry(): Carry | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return parse(raw);
}
