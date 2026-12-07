"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getInvoiceTemplateAction, setInvoiceTemplateAction } from "./actions";

/**
 * The look of a printed invoice. The business picks one in Settings; every invoice it shows uses it, and the server draws the PDF it
 * exports and emails in the same look (it keeps the choice, so a branch manager on another computer sees the owner's choice too)
 */
export type InvoiceTemplate = "classic" | "modern";
export const INVOICE_TEMPLATES: readonly InvoiceTemplate[] = ["classic", "modern"];
export const DEFAULT_TEMPLATE: InvoiceTemplate = "classic";

const KEY_PREFIX = "lv_invoice_template:";
const CHANGED = "lv-invoice-template";

const isTemplate = (value: unknown): value is InvoiceTemplate => INVOICE_TEMPLATES.includes(value as InvoiceTemplate);

function read(businessId: string): InvoiceTemplate {
  try {
    const stored = window.localStorage.getItem(`${KEY_PREFIX}${businessId}`);
    return isTemplate(stored) ? stored : DEFAULT_TEMPLATE;
  } catch {
    return DEFAULT_TEMPLATE;
  }
}

/** What this browser stored, or null when nothing was chosen here */
function stored(businessId: string): InvoiceTemplate | null {
  try {
    const value = window.localStorage.getItem(`${KEY_PREFIX}${businessId}`);
    return isTemplate(value) ? value : null;
  } catch {
    return null;
  }
}

function remember(businessId: string, template: InvoiceTemplate) {
  try {
    window.localStorage.setItem(`${KEY_PREFIX}${businessId}`, template);
  } catch {
    // Private window or blocked storage: the choice lasts until the page is closed
  }
  window.dispatchEvent(new Event(CHANGED));
}

// Once per page load and business: ask the server which template is chosen
const synced = new Set<string>();

async function syncWithServer(businessId: string) {
  if (synced.has(businessId)) return;
  synced.add(businessId);
  const answer = await getInvoiceTemplateAction();
  if (!answer.ok) {
    synced.delete(businessId);
    return;
  }
  const server = isTemplate(answer.data.template) ? answer.data.template : null;
  if (server !== null) {
    // The owner's choice wins on every computer
    if (stored(businessId) !== server) remember(businessId, server);
    return;
  }
  // The server does not know yet: tell it what was chosen here (only the owner may; for a manager this is refused and ignored)
  const local = stored(businessId);
  if (local !== null) await setInvoiceTemplateAction(local);
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The business's template, kept in this browser (it falls back to Classic where nothing is stored) */
export function useInvoiceTemplate(businessId: string): [InvoiceTemplate, (next: InvoiceTemplate) => void] {
  const template = useSyncExternalStore(subscribe, () => read(businessId), () => DEFAULT_TEMPLATE);
  useEffect(() => {
    void syncWithServer(businessId);
  }, [businessId]);
  const choose = useCallback(
    (next: InvoiceTemplate) => {
      remember(businessId, next);
      // The server draws the PDFs in this look from now on; an owner's choice only, a manager's is refused and ignored
      void setInvoiceTemplateAction(next);
    },
    [businessId],
  );
  return [template, choose];
}
