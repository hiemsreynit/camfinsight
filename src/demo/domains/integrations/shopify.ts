import "server-only";

import type { Integration, ShopifyOrderRecord } from "@/lib/types/integrations";
import { DemoError, conflict, forbidden, invalid, notFound, paginate } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { isoNow, newId, rng } from "../../core/util";
import { integrationsState } from "./state";

/** Shopify stores (integration-service): connect, imports, and the orders that need attention. */

const SHOPIFY_PAGE = "/settings/integrations/shopify";

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can manage integrations.");
};

function storeView(db: DemoDb, store: Integration): Integration {
  const needs = integrationsState(db).orders.filter((o) => o.integration_id === store.integration_id && o.status === "NEEDS_ATTENTION").length;
  return { ...store, needs_attention_count: needs };
}

function findStore(db: DemoDb, id: string): Integration {
  const store = integrationsState(db).integrations.find((s) => s.integration_id === id);
  if (!store) throw notFound("Integration");
  return store;
}

function findOrder(db: DemoDb, id: string): ShopifyOrderRecord {
  const order = integrationsState(db).orders.find((o) => o.shopify_order_record_id === id);
  if (!order) throw notFound("Shopify order");
  return order;
}

const itemBySku = (db: DemoDb, sku: string | null | undefined) =>
  sku ? db.core.items.find((i) => i.is_active && i.sku?.toLowerCase() === sku.trim().toLowerCase()) : undefined;

/** Turns the order into a sale: takes the stock out at the store's branch */
function post(db: DemoDb, order: ShopifyOrderRecord, by: string | null) {
  const branch = order.branch_id;
  for (const line of order.lines ?? []) {
    const item = itemBySku(db, line.sku);
    if (item && branch && order.record_type === "ORDER") item.stock[branch] = Math.max(0, (item.stock[branch] ?? 0) - line.quantity);
  }
  order.status = "POSTED";
  order.problem_code = null;
  order.problem_detail = null;
  order.posted_at = isoNow();
  order.sale_id = newId();
  if (by) {
    order.reviewed_at = isoNow();
    order.reviewed_by_user_id = by;
  }
}

/** Matches the lines again; posts the order when every line has an item */
function rematch(db: DemoDb, order: ShopifyOrderRecord): boolean {
  for (const line of order.lines ?? []) {
    if (line.unmatched && itemBySku(db, line.sku)) line.unmatched = false;
  }
  const left = (order.lines ?? []).filter((l) => l.unmatched);
  if (left.length === 0) {
    post(db, order, null);
    return true;
  }
  order.problem_detail = left.map((l) => l.sku ?? `${l.title} (no SKU)`).join(", ");
  return false;
}

export function registerShopify(r: Router) {
  r.get("/integrations", ({ db }) => integrationsState(db).integrations.map((s) => storeView(db, s)));

  r.post("/integrations/shopify/connect", (ctx) => {
    ownerOnly(ctx);
    const { db, body } = ctx;
    const domain = String(body?.shop_domain ?? "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    const branchId = String(body?.branch_id ?? "");
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)) {
      throw invalid("Enter your store's address, like my-store.myshopify.com.", { shop_domain: "Enter your store's address, like my-store.myshopify.com." });
    }
    const branch = db.core.branches.find((b) => b.branch_id === branchId && b.is_active);
    if (!branch) throw invalid("Choose an active branch.", { branch_id: "Choose an active branch." });
    const state = integrationsState(db);
    const live = state.integrations.filter((s) => s.provider === "SHOPIFY" && s.status !== "DISCONNECTED");
    const sameDomain = live.find((s) => s.shop_domain === domain);
    if (sameDomain && sameDomain.branch_id !== branchId) {
      throw conflict("STORE_ON_ANOTHER_BRANCH", "This store is already connected to another branch. Disconnect it there first.");
    }
    if (!sameDomain && live.some((s) => s.branch_id === branchId)) {
      throw conflict("BRANCH_ALREADY_CONNECTED", "This branch already has a store connected. Disconnect it first.");
    }
    // The demo skips Shopify's consent screen: the store is connected at once and the browser goes straight back
    const at = isoNow();
    const existing = state.integrations.find((s) => s.provider === "SHOPIFY" && s.shop_domain === domain && s.branch_id === branchId);
    if (existing) {
      Object.assign(existing, { status: "CONNECTED", connected_at: at, last_error: null, last_error_at: null, last_synced_at: at, connected_by_user_id: ctx.user.user_id });
    } else {
      state.integrations.push({
        integration_id: newId(),
        provider: "SHOPIFY",
        external_account_id: String(68_000_000_000 + rng(domain).int(1_000_000, 9_999_999)),
        shop_domain: domain,
        access_token_encrypted: null,
        status: "CONNECTED",
        connected_at: at,
        first_connected_at: at,
        last_synced_at: at,
        last_error: null,
        last_error_at: null,
        connected_by_user_id: ctx.user.user_id,
        business_id: db.core.business.business_id,
        branch_id: branchId,
        financial_account_id: null,
        inventory_import_status: "NOT_IMPORTED",
        inventory_imported_at: null,
        inventory_import_counts: null,
        customer_import_status: null,
        customer_imported_at: null,
        customer_import_counts: null,
      });
      state.storeSkus[state.integrations[state.integrations.length - 1].integration_id] = [];
    }
    return { authorize_url: SHOPIFY_PAGE };
  });

  // Shopify's redirect back after consent; the demo never sends the browser there, but answer it like the service would
  r.get(
    "/integrations/shopify/callback",
    () => new Response(null, { status: 302, headers: { Location: SHOPIFY_PAGE } }),
    { public: true },
  );

  r.post("/integrations/:id/retry", (ctx) => {
    ownerOnly(ctx);
    const store = findStore(ctx.db, ctx.params.id);
    if (store.status === "DISCONNECTED") throw conflict("INTEGRATION_DISCONNECTED", "This store is disconnected. Connect it again.");
    Object.assign(store, { status: "CONNECTED", last_error: null, last_error_at: null, last_synced_at: isoNow() });
    return storeView(ctx.db, store);
  });

  r.post("/integrations/:id/disconnect", (ctx) => {
    ownerOnly(ctx);
    const store = findStore(ctx.db, ctx.params.id);
    store.status = "DISCONNECTED";
    return storeView(ctx.db, store);
  });

  r.get("/integrations/:id/shopify-locations", ({ db, params }) => {
    const store = findStore(db, params.id);
    const base = store.external_account_id ?? "7100";
    return [
      { location_id: `${base}01`, name: "Shop floor" },
      { location_id: `${base}02`, name: "Back store room" },
    ];
  });

  r.post("/integrations/:id/inventory-import", (ctx) => {
    ownerOnly(ctx);
    const store = findStore(ctx.db, ctx.params.id);
    if (store.status === "DISCONNECTED") throw conflict("INTEGRATION_DISCONNECTED", "This store is disconnected. Connect it again.");
    const skus = integrationsState(ctx.db).storeSkus[store.integration_id] ?? [];
    const existing = skus.filter((sku) => itemBySku(ctx.db, sku)).length;
    Object.assign(store, {
      inventory_import_status: "DONE",
      inventory_imported_at: isoNow(),
      inventory_import_counts: { created: 0, existing, created_without_sku: 0, failed: 0, no_sku: 0 },
      last_synced_at: isoNow(),
    });
    return storeView(ctx.db, store);
  });

  r.post("/integrations/:id/customer-import", (ctx) => {
    ownerOnly(ctx);
    const store = findStore(ctx.db, ctx.params.id);
    if (store.status === "DISCONNECTED") throw conflict("INTEGRATION_DISCONNECTED", "This store is disconnected. Connect it again.");
    Object.assign(store, {
      customer_import_status: "DONE",
      customer_imported_at: isoNow(),
      customer_import_counts: { created: 0, existing: store.customer_import_counts ? store.customer_import_counts.created + store.customer_import_counts.existing : 0, failed: 0 },
    });
    return storeView(ctx.db, store);
  });

  r.post("/integrations/:id/publish-product", (ctx) => {
    const store = findStore(ctx.db, ctx.params.id);
    if (store.status === "DISCONNECTED") throw conflict("INTEGRATION_DISCONNECTED", "This store is disconnected. Connect it again.");
    const sku = String(ctx.body?.sku ?? "").trim();
    const name = String(ctx.body?.item_name ?? "").trim();
    const price = Number(ctx.body?.price);
    if (!sku || !name || !Number.isFinite(price) || price < 0) throw invalid("The item needs a name, a SKU and a price.");
    const state = integrationsState(ctx.db);
    const skus = (state.storeSkus[store.integration_id] ??= []);
    const product_id = String(8_900_000_000 + rng(`${store.integration_id}:${sku}`).int(1_000_000, 9_999_999));
    if (skus.some((s) => s.toLowerCase() === sku.toLowerCase())) return { result: "ALREADY_IN_STORE", product_id };
    skus.push(sku);
    return { result: "CREATED", product_id };
  });

  r.get("/integrations/:id/shopify-orders", ({ db, params, query }) => {
    findStore(db, params.id);
    const status = query.get("status")?.toUpperCase() ?? "NEEDS_ATTENTION";
    const rows = integrationsState(db)
      .orders.filter((o) => o.integration_id === params.id && (status === "ALL" || o.status === status))
      .sort((a, b) => b.received_at.localeCompare(a.received_at));
    return paginate(rows, query, { defaultSize: 100 });
  });

  r.post("/integrations/:id/shopify-orders/retry-unmatched", ({ db, params }) => {
    findStore(db, params.id);
    let posted = 0;
    let waiting = 0;
    for (const order of integrationsState(db).orders) {
      if (order.integration_id !== params.id || order.status !== "NEEDS_ATTENTION" || order.problem_code !== "UNMATCHED_SKU") continue;
      if (rematch(db, order)) posted++;
      else waiting++;
    }
    return { posted, waiting };
  });

  r.post("/integrations/shopify-orders/:recordId/:action", (ctx) => {
    const { db, params, user } = ctx;
    const order = findOrder(db, params.recordId);
    if (order.status !== "NEEDS_ATTENTION") throw conflict("RECORD_NOT_IN_ATTENTION", "This order was already handled.");
    switch (params.action) {
      case "retry":
        if (order.problem_code === "UNMATCHED_SKU") rematch(db, order);
        else if (order.problem_code === "SALE_FAILED" || order.problem_code === "ORDER_NOT_FOUND") post(db, order, user.user_id);
        else throw conflict("ACTION_NOT_ALLOWED", "This order can't be tried again.");
        return order;
      case "reject":
        if (order.problem_code === "PARTIAL_REFUND") throw conflict("ACTION_NOT_ALLOWED", "Mark this refund as handled instead.");
        Object.assign(order, { status: "REJECTED", reviewed_at: isoNow(), reviewed_by_user_id: user.user_id });
        return order;
      case "handle":
        if (order.problem_code !== "PARTIAL_REFUND") throw conflict("ACTION_NOT_ALLOWED", "Only a partial refund can be marked as handled.");
        Object.assign(order, { status: "POSTED", posted_at: isoNow(), reviewed_at: isoNow(), reviewed_by_user_id: user.user_id });
        return order;
      case "link": {
        if (order.problem_code !== "UNMATCHED_SKU") throw conflict("ACTION_NOT_ALLOWED", "Only an order with an unmatched item can be linked.");
        const links = Array.isArray(ctx.body?.lines) ? (ctx.body.lines as { line_index: number; item_id: string; sku?: string }[]) : [];
        if (links.length === 0) throw invalid("Choose an item for the line.");
        let sku_write: "WRITTEN" | "ALREADY_HAS_SKU" | null = null;
        for (const link of links) {
          const line = order.lines?.find((l) => l.line_index === link.line_index);
          const item = db.core.items.find((i) => i.item_id === link.item_id && i.is_active);
          if (!line) throw invalid("That line isn't on this order.");
          if (!item) throw new DemoError(404, "ITEM_NOT_FOUND", "That item doesn't exist or is inactive.");
          if (link.sku) {
            sku_write = line.sku ? "ALREADY_HAS_SKU" : "WRITTEN";
          }
          // The line now sells this item: its SKU is the item's from here on
          line.sku = item.sku ?? line.sku;
          line.unmatched = false;
        }
        const posted = rematch(db, order);
        const other_unmatched_count = integrationsState(db).orders.filter(
          (o) => o.integration_id === order.integration_id && o.status === "NEEDS_ATTENTION" && o.problem_code === "UNMATCHED_SKU",
        ).length;
        return { record: order, stock_moved: posted, other_unmatched_count, sku_write };
      }
      default:
        throw notFound("Action");
    }
  });
}
