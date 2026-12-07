import "server-only";

import type { Integration, ShopifyOrderLine, ShopifyOrderRecord, WebillConnection, WebillPaymentUpdate } from "@/lib/types/integrations";
import type { BakongStatus, KhqrChannel, KhqrPayment } from "@/lib/types/khqr";
import { type DemoDb, domainState } from "../../core/store";
import { daysAgo, rng, round2, stableId } from "../../core/util";
import { BRANCH, BUSINESS_ID, EXCHANGE_RATE, USER, itemIdBySku } from "../../seed/core";

/** Shopify stores and their orders, the Bakong KHQR connection and payments, and the WeBill365 connection. */

export type BakongState = {
  status: BakongStatus;
  account_username: string | null;
  account_name: string | null;
  merchant_city: string | null;
  branch_id: string | null;
  preferred_channel: KhqrChannel;
  last_error: string | null;
};

export type DemoKhqrPayment = KhqrPayment & { created_at: string };

/** A WeBill365 bill made for an invoice */
export type WebillBill = { invoice_id: string; bill_no: string; expires_at: string; khqr_svg: string; created_at: string };

export type IntegrationsState = {
  integrations: Integration[];
  orders: ShopifyOrderRecord[];
  /** SKUs already in a store, per integration (so publishing one twice says ALREADY_IN_STORE) */
  storeSkus: Record<string, string[]>;
  bakong: BakongState;
  khqrPayments: DemoKhqrPayment[];
  webill: WebillConnection | null;
  paymentUpdates: WebillPaymentUpdate[];
  webillBills: WebillBill[];
};

export const STORE_ID = stableId("integration:shopify:riverside");
export const SHOP_DOMAIN = "riverside-minimart.myshopify.com";

type LineSeed = [sku: string | null, qty: number, title?: string];

function seedOrders(db: DemoDb): ShopifyOrderRecord[] {
  const r = rng("shopify-orders");
  const item = (sku: string) => db.core.items.find((i) => i.item_id === itemIdBySku(sku));
  const lines = (seeds: LineSeed[], unmatchedSkus: string[] = []): ShopifyOrderLine[] =>
    seeds.map(([sku, quantity, title], line_index) => ({
      line_index,
      title: title ?? (sku ? (item(sku)?.item_name ?? sku) : "Item"),
      sku,
      quantity,
      price: sku && item(sku) ? item(sku)!.selling_price : round2(r.float(2, 9)),
      gift_card: false,
      unmatched: sku === null || unmatchedSkus.includes(sku) || !item(sku),
    }));
  const total = (ls: ShopifyOrderLine[]) => round2(ls.reduce((sum, l) => sum + l.price * l.quantity, 0));

  type Seed = { n: number; days: number; lines: LineSeed[]; status: ShopifyOrderRecord["status"]; problem?: ShopifyOrderRecord["problem_code"]; detail?: string; type?: "REFUND"; currency?: string; amount?: number };
  const seeds: Seed[] = [
    { n: 1031, days: 19, lines: [["BEV-001", 24], ["SNK-001", 6]], status: "POSTED" },
    { n: 1032, days: 17, lines: [["DRY-006", 4], ["SNK-005", 3]], status: "POSTED" },
    { n: 1033, days: 15, lines: [["PRC-003", 2]], status: "REJECTED", problem: "UNSUPPORTED_CURRENCY", currency: "THB", amount: 520 },
    { n: 1034, days: 14, lines: [["DRY-001", 2], ["DRY-005", 3], ["DRY-003", 2]], status: "POSTED" },
    { n: 1035, days: 12, lines: [["BEV-003", 12]], status: "POSTED" },
    { n: 1036, days: 10, lines: [["SNK-004", 2], ["RM-GIFTBOX-01", 1, "Pepper & cashew gift box"]], status: "NEEDS_ATTENTION", problem: "UNMATCHED_SKU" },
    { n: 1037, days: 9, lines: [["HSE-002", 2], ["HSE-001", 2]], status: "POSTED" },
    { n: 1038, days: 7, lines: [["DRY-006", 10]], status: "NEEDS_ATTENTION", problem: "SALE_FAILED", detail: "Not enough Kampot pepper 100g in stock at Phnom Penh – BKK1." },
    { n: 1039, days: 6, lines: [["BEV-004", 6], ["SNK-003", 10]], status: "POSTED" },
    { n: 1040, days: 5, lines: [[null, 1, "Reusable shopping tote"], ["BEV-002", 6]], status: "NEEDS_ATTENTION", problem: "UNMATCHED_SKU" },
    { n: 1041, days: 4, lines: [["PRC-001", 2], ["PRC-002", 3]], status: "POSTED" },
    { n: 1042, days: 3, lines: [["SNK-002", 4], ["BEV-005", 6]], status: "NEEDS_ATTENTION", problem: "TOTAL_MISMATCH" },
    { n: 1039, days: 2, lines: [["SNK-003", 4]], status: "NEEDS_ATTENTION", problem: "PARTIAL_REFUND", type: "REFUND" },
    { n: 1043, days: 1, lines: [["BEV-001", 48]], status: "POSTED" },
    { n: 1044, days: 0, lines: [["DRY-002", 5], ["BEV-006", 12]], status: "POSTED" },
  ];
  return seeds.map((s, index) => {
    const ls = lines(s.lines);
    const amount = s.amount ?? (s.type === "REFUND" ? round2(total(ls) * 0.5) : total(ls));
    const received_at = daysAgo(s.days, 9 + (index % 10), (index * 13) % 60);
    let detail = s.detail ?? null;
    if (s.problem === "TOTAL_MISMATCH") detail = `$${amount.toFixed(2)} vs $${(amount - 0.6).toFixed(2)}`;
    if (s.problem === "UNMATCHED_SKU") detail = ls.filter((l) => l.unmatched).map((l) => l.sku ?? `${l.title} (no SKU)`).join(", ");
    const orderId = String(5_812_300_000 + s.n);
    return {
      shopify_order_record_id: stableId(`shopify-order:${index}`),
      integration_id: STORE_ID,
      record_type: s.type ?? "ORDER",
      external_id: s.type === "REFUND" ? String(9_120_400_000 + index) : orderId,
      order_external_id: orderId,
      order_number: String(s.n),
      total_amount: amount,
      currency: s.currency ?? "USD",
      processed_at: received_at,
      status: s.status,
      problem_code: s.problem ?? null,
      problem_detail: detail,
      lines: ls,
      sale_id: null,
      received_at,
      posted_at: s.status === "POSTED" ? received_at : null,
      reviewed_at: s.status === "REJECTED" ? daysAgo(s.days - 1, 10) : null,
      reviewed_by_user_id: s.status === "REJECTED" ? USER.owner : null,
      business_id: BUSINESS_ID,
      branch_id: BRANCH.phnomPenh,
    };
  });
}

function seed(db: DemoDb): IntegrationsState {
  const shopifyItems = db.core.items.filter((i) => i.source === "SHOPIFY" && i.sku).map((i) => i.sku!);
  return {
    integrations: [
      {
        integration_id: STORE_ID,
        provider: "SHOPIFY",
        external_account_id: "68123459001",
        shop_domain: SHOP_DOMAIN,
        access_token_encrypted: null,
        status: "CONNECTED",
        connected_at: daysAgo(120),
        first_connected_at: daysAgo(120),
        last_synced_at: new Date(Date.now() - 42 * 60_000).toISOString(),
        last_error: null,
        last_error_at: null,
        connected_by_user_id: USER.owner,
        business_id: BUSINESS_ID,
        branch_id: BRANCH.phnomPenh,
        financial_account_id: null,
        inventory_import_status: "DONE",
        inventory_imported_at: daysAgo(120, 11),
        inventory_import_counts: { created: shopifyItems.length, existing: 14, created_without_sku: 0, failed: 0, no_sku: 1 },
        customer_import_status: "DONE",
        customer_imported_at: daysAgo(119, 9),
        customer_import_counts: { created: 4, existing: 2, failed: 0 },
      },
    ],
    orders: seedOrders(db),
    storeSkus: { [STORE_ID]: [...shopifyItems, ...db.core.items.slice(0, 14).map((i) => i.sku ?? "")].filter(Boolean) },
    bakong: {
      status: "CONNECTED",
      account_username: "riverside_mart@aclb",
      account_name: "RIVERSIDE MINI MART",
      merchant_city: "Phnom Penh",
      branch_id: BRANCH.phnomPenh,
      preferred_channel: "BAKONG",
      last_error: null,
    },
    khqrPayments: [],
    webill: {
      integration_id: stableId("integration:webill365:riverside"),
      status: "CONNECTED",
      client_id: "RVSIDE-MART-0291",
      client_secret_mask: "••••••••7c1e",
      branch_id: BRANCH.phnomPenh,
      parent_account_no_usd: "001-284-9917",
      parent_account_no_khr: "001-284-9925",
      connected_at: daysAgo(64),
      last_error: null,
      last_error_at: null,
    },
    paymentUpdates: [
      { webill_callback_event_id: stableId("webill-event:1"), webill_bill_no: "WB2611-00412", received_at: daysAgo(16, 14, 5), amount: 386.4, currency: "USD", process_status: "PROCESSED", error_message: null },
      { webill_callback_event_id: stableId("webill-event:2"), webill_bill_no: "WB2611-00437", received_at: daysAgo(11, 10, 41), amount: 540, currency: "USD", process_status: "PROCESSED", error_message: null },
      { webill_callback_event_id: stableId("webill-event:3"), webill_bill_no: "WB2611-00455", received_at: daysAgo(8, 16, 12), amount: Math.round(200 * EXCHANGE_RATE), currency: "KHR", process_status: "FAILED", error_message: "No invoice of this business has bill WB2611-00455." },
      { webill_callback_event_id: stableId("webill-event:4"), webill_bill_no: "WB2612-00018", received_at: daysAgo(3, 9, 27), amount: 132.5, currency: "USD", process_status: "PROCESSED", error_message: null },
      { webill_callback_event_id: stableId("webill-event:5"), webill_bill_no: "WB2612-00031", received_at: daysAgo(1, 18, 3), amount: 75, currency: "USD", process_status: "FAILED", error_message: "The invoice was already paid in full; the payment couldn't be recorded." },
      { webill_callback_event_id: stableId("webill-event:6"), webill_bill_no: "WB2612-00040", received_at: daysAgo(0, 8, 50), amount: 615000, currency: "KHR", process_status: "RECEIVED", error_message: null },
    ],
    webillBills: [],
  };
}

export const integrationsState = (db: DemoDb) => domainState<IntegrationsState>(db, "integrations", seed);

/**
 * An invoice of the sales domain, read loosely from the sandbox (domains don't import each other): any domain state
 * holding an `invoices` array of records with `invoice_id`. Null when the sales domain has no such invoice.
 */
export function lookupInvoice(db: DemoDb, invoiceId: string): { number: string | null; amount: number | null; currency: "USD" | "KHR"; status: string | null; branch_id: string | null } | null {
  for (const state of db.domains.values()) {
    if (!state || typeof state !== "object") continue;
    for (const [key, value] of Object.entries(state as Record<string, unknown>)) {
      if (!/invoice/i.test(key) || !Array.isArray(value)) continue;
      const found = value.find((row) => row && typeof row === "object" && (row as Record<string, unknown>).invoice_id === invoiceId) as Record<string, unknown> | undefined;
      if (!found) continue;
      const num = (v: unknown) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
      const amount = num(found.balance_due) ?? num(found.amount_due) ?? num(found.total_amount) ?? num(found.total);
      return {
        number: typeof found.invoice_number === "string" ? found.invoice_number : null,
        amount,
        currency: found.currency === "KHR" ? "KHR" : "USD",
        status: typeof found.status === "string" ? found.status.toUpperCase() : null,
        branch_id: typeof found.branch_id === "string" ? found.branch_id : null,
      };
    }
  }
  return null;
}
