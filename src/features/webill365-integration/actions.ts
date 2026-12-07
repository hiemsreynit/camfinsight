"use server";

import { ApiError } from "@/lib/api/client";
import { listBranches } from "@/lib/api/integrations";
import {
  disconnectWebill,
  getInvoicePayment,
  getWebill,
  listPaymentUpdates,
  retryBill,
  retryPaymentUpdate,
  saveCredentials,
  type CredentialsBody,
} from "@/lib/api/webill";
import { loadError } from "./content";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string; data?: unknown };

async function answer<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
      return { ok: false, code: error.code, message: error.message, data: error.data };
    }
    if (error instanceof ApiError && error.code === "DEPENDENCY_UNAVAILABLE") {
      return { ok: false, code: error.code, message: error.message };
    }
    return { ok: false, code: "UNAVAILABLE", message: loadError.text };
  }
}

/** The page: the connection, how many payments need attention, and the branches (every status, because the card names its branch even after it is deactivated) */
export async function loadWebillAction() {
  return answer(async () => {
    const [overview, branches] = await Promise.all([getWebill(), listBranches()]);
    return { overview, branches };
  });
}

export async function saveCredentialsAction(body: CredentialsBody) {
  return answer(() => saveCredentials(body));
}

export async function disconnectWebillAction() {
  return answer(() => disconnectWebill());
}

export async function loadPaymentUpdatesAction() {
  return answer(() => listPaymentUpdates());
}

export async function retryPaymentUpdateAction(webill_callback_event_id: string) {
  return answer(() => retryPaymentUpdate(webill_callback_event_id));
}

export async function loadInvoicePaymentAction(invoice_id: string) {
  return answer(() => getInvoicePayment(invoice_id));
}

export async function retryBillAction(invoice_id: string) {
  return answer(() => retryBill(invoice_id));
}

