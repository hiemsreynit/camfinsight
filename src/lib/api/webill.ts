import "server-only";

import type { WebillConnection, WebillInvoicePayment, WebillOverview, WebillPaymentUpdate } from "@/lib/types/integrations";
import { api } from "./client";

const UPDATES_PAGE = 100;

export type CredentialsBody = {
  client_id: string;
  client_secret: string;
  branch_id: string;
  parent_account_no_usd: string | null;
  parent_account_no_khr: string | null;
};

export type IntegrationPageResponse<T> = {
  items: T[];
  page: number;
  size: number;
  total_elements: number;
  total_pages: number;
};

export const getWebill = () => api<WebillOverview>("/integrations/webill365");

export const saveCredentials = (body: CredentialsBody) => api<WebillConnection>("/integrations/webill365/credentials", { method: "PUT", body });

export const disconnectWebill = () => api<WebillConnection>("/integrations/webill365/disconnect", { method: "POST" });

export const listPaymentUpdatesPage = (params?: { status?: string; page?: number; size?: number }) => {
  const status = encodeURIComponent(params?.status ?? "FAILED");
  const page = params?.page ?? 0;
  const size = params?.size ?? UPDATES_PAGE;
  return api<IntegrationPageResponse<WebillPaymentUpdate>>(`/integrations/webill365/payment-updates?status=${status}&page=${page}&size=${size}`);
};

export const listPaymentUpdates = async () => {
  const first = await listPaymentUpdatesPage({ page: 0 });
  if (!Array.isArray(first.items) || !Number.isInteger(first.total_pages) || first.total_pages < 0) {
    throw new Error("WebBill365 returned an invalid payment updates page.");
  }
  const rows = [...first.items];
  for (let page = 1; page < first.total_pages; page += 1) {
    const next = await listPaymentUpdatesPage({ page });
    if (!Array.isArray(next.items)) throw new Error("WebBill365 returned an invalid payment updates page.");
    rows.push(...next.items);
  }
  return rows;
};

export const retryPaymentUpdate = (webill_callback_event_id: string) =>
  api<WebillPaymentUpdate>(`/integrations/webill365/payment-updates/${encodeURIComponent(webill_callback_event_id)}/retry`, { method: "POST" });

export const getInvoicePayment = (invoice_id: string) =>
  api<WebillInvoicePayment>(`/integrations/webill365/invoices/${encodeURIComponent(invoice_id)}/payment`);

export const retryBill = (invoice_id: string) =>
  api<WebillInvoicePayment>(`/integrations/webill365/invoices/${encodeURIComponent(invoice_id)}/bill`, { method: "POST" });

