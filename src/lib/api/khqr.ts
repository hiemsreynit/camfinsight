import "server-only";

import type { BakongConnection, KhqrChannel, KhqrPayment } from "@/lib/types/khqr";
import { api } from "./client";

export type BakongCredentialsBody = {
  account_username: string;
  account_name: string;
  merchant_city: string | null;
  branch_id: string;
};

const payment = (id: string) => `/integrations/khqr-payments/${encodeURIComponent(id)}`;

export const getBakong = () => api<BakongConnection>("/integrations/bakong");

export const saveBakongCredentials = (body: BakongCredentialsBody) => api<BakongConnection>("/integrations/bakong/credentials", { method: "PUT", body });

export const disconnectBakong = () => api<BakongConnection>("/integrations/bakong/disconnect", { method: "POST" });

export const saveBakongPreferences = (preferred_channel: KhqrChannel) => api<BakongConnection>("/integrations/bakong/preferences", { method: "PUT", body: { preferred_channel } });

export const createKhqrPayment = (invoice_id: string) => api<KhqrPayment>("/integrations/khqr-payments", { method: "POST", body: { invoice_id } });

export const getKhqrPayment = (id: string) => api<KhqrPayment>(payment(id));

export const cancelKhqrPayment = (id: string) => api<KhqrPayment>(`${payment(id)}/cancel`, { method: "POST" });

export const switchKhqrToWebill = (id: string) => api<KhqrPayment>(`${payment(id)}/use-webill`, { method: "POST" });
