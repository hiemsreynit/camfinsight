import "server-only";

import type { Branch } from "@/lib/types/business-and-branches";
import type { Integration, LinkAnswer, RetryUnmatchedAnswer, ShopifyOrderRecord } from "@/lib/types/integrations";
import { api } from "./client";
import type { IntegrationPageResponse } from "./webill";

const RECORDS_PAGE = 100;

export type ShopifyLocation = { location_id: string; name: string };
export type RecordAction = "retry" | "reject" | "handle";
export type ConnectStoreRequest = { shop_domain: string; branch_id: string };
export type ConnectStoreResponse = { authorize_url: string };
export type InventoryImportRequest = { location_id?: string };
/** `sku`: also give the line's Shopify product this SKU, when it has none (needs the store's write_products permission) */
export type LinkLineInput = { line_index: number; item_id: string; sku?: string };

export type PublishProductInput = { item_name: string; sku: string; price: number };
export type PublishProductAnswer = { result: "CREATED" | "ALREADY_IN_STORE"; product_id: string };

/** Adds an item of ours to the store as a product (name, SKU and price, no stock) */
export const publishProduct = (integration_id: string, body: PublishProductInput) =>
  api<PublishProductAnswer>(`/integrations/${encodeURIComponent(integration_id)}/publish-product`, { method: "POST", body });

export const listIntegrations = () => api<Integration[]>("/integrations");

/** Every status, because a store's card names its branch even after the branch is deactivated */
export const listBranches = () => api<Branch[]>("/branches?status=all");

export const connectStore = (shop_domain: string, branch_id: string) =>
  api<ConnectStoreResponse>("/integrations/shopify/connect", { method: "POST", body: { shop_domain, branch_id } satisfies ConnectStoreRequest });

export const retryStore = (integration_id: string) =>
  api<Integration>(`/integrations/${encodeURIComponent(integration_id)}/retry`, { method: "POST" });

export const disconnectStore = (integration_id: string) =>
  api<Integration>(`/integrations/${encodeURIComponent(integration_id)}/disconnect`, { method: "POST" });

export const listLocations = (integration_id: string) =>
  api<ShopifyLocation[]>(`/integrations/${encodeURIComponent(integration_id)}/shopify-locations`);

export const startImport = (integration_id: string, location_id?: string) =>
  api<Integration>(`/integrations/${encodeURIComponent(integration_id)}/inventory-import`, {
    method: "POST",
    body: location_id ? ({ location_id } satisfies InventoryImportRequest) : undefined,
  });

export const startCustomerImport = (integration_id: string) =>
  api<Integration>(`/integrations/${encodeURIComponent(integration_id)}/customer-import`, { method: "POST" });

export const listShopifyOrderPage = (integration_id: string, params?: { page?: number; size?: number }) => {
  const page = params?.page ?? 0;
  const size = params?.size ?? RECORDS_PAGE;
  return api<IntegrationPageResponse<ShopifyOrderRecord>>(
    `/integrations/${encodeURIComponent(integration_id)}/shopify-orders?page=${page}&size=${size}`,
  );
};

export const listRecords = async (integration_id: string) => (await listShopifyOrderPage(integration_id)).items;

export const actOnRecord = (record_id: string, action: RecordAction) =>
  api<ShopifyOrderRecord>(`/integrations/shopify-orders/${encodeURIComponent(record_id)}/${action}`, { method: "POST" });

export const retryShopifyOrder = (record_id: string) => actOnRecord(record_id, "retry");
export const rejectShopifyOrder = (record_id: string) => actOnRecord(record_id, "reject");
export const handleShopifyOrder = (record_id: string) => actOnRecord(record_id, "handle");

export const linkRecord = (record_id: string, lines: LinkLineInput[]) =>
  api<LinkAnswer>(`/integrations/shopify-orders/${encodeURIComponent(record_id)}/link`, { method: "POST", body: { lines } });

export const retryUnmatched = (integration_id: string) =>
  api<RetryUnmatchedAnswer>(`/integrations/${encodeURIComponent(integration_id)}/shopify-orders/retry-unmatched`, { method: "POST" });

export {
  disconnectWebill,
  getInvoicePayment,
  getWebill,
  listPaymentUpdates,
  listPaymentUpdatesPage,
  retryBill,
  retryPaymentUpdate,
  saveCredentials,
  type CredentialsBody,
  type IntegrationPageResponse,
} from "./webill";
