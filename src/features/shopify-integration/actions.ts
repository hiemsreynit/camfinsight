"use server";

import {
  actOnRecord,
  connectStore,
  disconnectStore,
  listBranches,
  listIntegrations,
  listLocations,
  linkRecord,
  publishProduct,
  listRecords,
  listShopifyOrderPage,
  retryStore,
  retryUnmatched,
  startCustomerImport,
  startImport,
  type RecordAction,
} from "@/lib/api/integrations";
import { ApiError } from "@/lib/api/client";
import { getMyBusiness } from "@/lib/api/business";
import { createItem, listCategories, listUnits, searchActiveItems, type NewItem } from "@/lib/api/items";
import { PAGE_SIZE as RECORDS_PAGE_SIZE } from "@/lib/page-size";
import { loadError, publishText } from "./content";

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

export async function loadStoresAction() {
  return answer(async () => {
    const [integrations, branches] = await Promise.all([listIntegrations(), listBranches()]);
    return { integrations, branches };
  });
}

export async function loadRecordsAction(integration_id: string) {
  return answer(() => listRecords(integration_id));
}

/** One page (1-based) of the held orders, with the total, for the Needs attention tab */
export async function loadRecordsPageAction(integration_id: string, page: number) {
  return answer(() => listShopifyOrderPage(integration_id, { page: Math.max(0, page - 1), size: RECORDS_PAGE_SIZE }));
}

export async function connectStoreAction(shop_domain: string, branch_id: string) {
  return answer(() => connectStore(shop_domain, branch_id));
}

export async function retryStoreAction(integration_id: string) {
  return answer(() => retryStore(integration_id));
}

export async function disconnectStoreAction(integration_id: string) {
  return answer(() => disconnectStore(integration_id));
}

export async function loadLocationsAction(integration_id: string) {
  return answer(() => listLocations(integration_id));
}

export async function startImportAction(integration_id: string, location_id?: string) {
  return answer(() => startImport(integration_id, location_id));
}

export async function startCustomerImportAction(integration_id: string) {
  return answer(() => startCustomerImport(integration_id));
}

export async function recordAction(record_id: string, action: RecordAction) {
  return answer(() => actOnRecord(record_id, action));
}

export async function linkRecordAction(record_id: string, lines: { line_index: number; item_id: string }[]) {
  return answer(() => linkRecord(record_id, lines));
}

export async function retryUnmatchedAction(integration_id: string) {
  return answer(() => retryUnmatched(integration_id));
}

export async function searchItemsAction(search: string) {
  return answer(() => searchActiveItems(search));
}

export async function itemChoicesAction() {
  return answer(async () => {
    const [categories, units] = await Promise.all([listCategories(), listUnits()]);
    return { categories, units };
  });
}

export async function createItemAction(body: NewItem) {
  return answer(() => createItem(body));
}

export async function myBusinessAction() {
  return answer(() => getMyBusiness());
}

/** "Publish to Shopify": the item goes to every store that is connected. The answer says what each store did. */
export async function publishItemAction(item: { item_name: string; sku: string; price: number }) {
  return answer(async () => {
    const stores = (await listIntegrations()).filter((store) => store.provider === "SHOPIFY" && store.status !== "DISCONNECTED");
    if (stores.length === 0) throw new ApiError(404, "NO_STORE", publishText.noStore);
    const done: { shop_domain: string; result: "CREATED" | "ALREADY_IN_STORE" }[] = [];
    for (const store of stores) {
      const added = await publishProduct(store.integration_id, item);
      done.push({ shop_domain: store.shop_domain ?? "", result: added.result });
    }
    return done;
  });
}
