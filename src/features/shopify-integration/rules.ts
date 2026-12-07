import type { Integration, ShopifyOrderRecord, ShopifyProblemCode } from "@/lib/types/integrations";
import { customerCountWords, customerImportNotes, fieldErrors, fill, importCountWords, importNotes } from "./content";

export const SHOP_DOMAIN_MAX = 255;

export const normalizeDomain = (value: string) => value.trim().toLowerCase();

/** `{name}.myshopify.com`, where `{name}` has only lowercase letters, digits and hyphens and starts with a letter or digit */
const DOMAIN = /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/;

export function shopDomainError(value: string): string | undefined {
  const domain = normalizeDomain(value);
  return domain.length <= SHOP_DOMAIN_MAX && DOMAIN.test(domain) ? undefined : fieldErrors.shopDomain;
}

export function branchError(branch_id: string, activeBranchIds: string[]): string | undefined {
  return activeBranchIds.includes(branch_id) ? undefined : fieldErrors.branch;
}

export type RecordAction = "link" | "retry" | "reject" | "handle";

export const RECORD_ACTIONS: Record<ShopifyProblemCode, readonly RecordAction[]> = {
  UNMATCHED_SKU: ["link", "retry", "reject"],
  SALE_FAILED: ["retry", "reject"],
  ORDER_NOT_FOUND: ["retry", "reject"],
  UNSUPPORTED_CURRENCY: ["reject"],
  TOTAL_MISMATCH: ["reject"],
  PARTIAL_REFUND: ["handle"],
};

export const linkNeedsRetry = (record: Pick<ShopifyOrderRecord, "lines">): boolean => !record.lines?.some((line) => line.unmatched);

export function importNote(integration: Integration): string | null {
  const { status, inventory_import_status: state, inventory_import_counts: counts } = integration;
  if (status === "DISCONNECTED" || !state) return null;
  if (state !== "DONE") return importNotes[state];
  const created = counts?.created ?? 0;
  const existing = counts?.existing ?? 0;
  const created_without_sku = counts?.created_without_sku;
  const word = (forms: readonly [string, string], count: number) => forms[count === 1 ? 0 : 1];
  const values = {
    created,
    existing,
    failed: counts?.failed ?? 0,
    products: word(importCountWords.products, created),
    were: word(importCountWords.were, existing),
  };
  if (created_without_sku === null || created_without_sku === undefined) return fill(importNotes.DONE_WITHOUT_CLAUSE, values);
  return fill(importNotes.DONE, { ...values, created_without_sku });
}

export function customerImportNote(integration: Integration): string | null {
  const { status, customer_import_status: state, customer_import_counts: counts } = integration;
  if (status === "DISCONNECTED" || !state) return null;
  if (state !== "DONE") return customerImportNotes[state];
  const created = counts?.created ?? 0;
  const existing = counts?.existing ?? 0;
  return fill(customerImportNotes.DONE, {
    created,
    existing,
    failed: counts?.failed ?? 0,
    customers: customerCountWords.customers[created === 1 ? 0 : 1],
    were: customerCountWords.were[existing === 1 ? 0 : 1],
  });
}

/** Whether "Add customers from Shopify" is offered: outside a run in progress and never on a DISCONNECTED store */
export const customerImportOffered = (integration: Integration) =>
  integration.status !== "DISCONNECTED" && integration.customer_import_status !== "RUNNING";

export function importOffered(integration: Integration): boolean {
  const { status, inventory_import_status: state } = integration;
  return status !== "DISCONNECTED" && state !== "FIRST_RUNNING" && state !== "RUNNING";
}
