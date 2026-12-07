"use server";

import { ApiError } from "@/lib/api/client";
import { listBranches } from "@/lib/api/integrations";
import {
  cancelKhqrPayment,
  createKhqrPayment,
  disconnectBakong,
  getBakong,
  getKhqrPayment,
  saveBakongCredentials,
  saveBakongPreferences,
  switchKhqrToWebill,
  type BakongCredentialsBody,
} from "@/lib/api/khqr";
import type { KhqrChannel } from "@/lib/types/khqr";
import { loadError } from "./content";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; code: string; status: number; message: string; fields?: Record<string, string> };

const asFields = (data: unknown): Record<string, string> | undefined =>
  data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, string>) : undefined;

async function answer<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status >= 400 && error.status < 500) {
        return { ok: false, code: error.code, status: error.status, message: error.message, fields: error.code === "VALIDATION_FAILED" ? asFields(error.data) : undefined };
      }
      if (error.code === "DEPENDENCY_UNAVAILABLE") return { ok: false, code: error.code, status: error.status, message: error.message };
    }
    return { ok: false, code: "UNAVAILABLE", status: 0, message: loadError.text };
  }
}

/** The page: the connection, and the branches (every status, so the card can still name a deactivated one) */
export async function loadBakongAction() {
  return answer(async () => {
    const [connection, branches] = await Promise.all([getBakong(), listBranches()]);
    return { connection, branches };
  });
}

export async function saveBakongAction(body: BakongCredentialsBody) {
  return answer(() => saveBakongCredentials(body));
}

export async function disconnectBakongAction() {
  return answer(() => disconnectBakong());
}

export async function savePreferredChannelAction(channel: KhqrChannel) {
  return answer(() => saveBakongPreferences(channel));
}

export async function createKhqrPaymentAction(invoice_id: string) {
  return answer(() => createKhqrPayment(invoice_id));
}

export async function readKhqrPaymentAction(id: string) {
  return answer(() => getKhqrPayment(id));
}

export async function cancelKhqrPaymentAction(id: string) {
  return answer(() => cancelKhqrPayment(id));
}

export async function switchToWebillAction(id: string) {
  return answer(() => switchKhqrToWebill(id));
}
