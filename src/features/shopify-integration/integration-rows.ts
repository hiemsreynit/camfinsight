import type { Integration, ShopifyOrderRecord } from "@/lib/types/integrations";

export type IntegrationRows = {
  integrations: Integration[];
  records: ShopifyOrderRecord[];
};

export const shopifyStores = (rows: IntegrationRows): Integration[] => rows.integrations.filter((row) => row.provider === "SHOPIFY");

export function needsAttentionCount(rows: IntegrationRows, integration_id: string): number {
  const counted = rows.integrations.find((row) => row.integration_id === integration_id)?.needs_attention_count;
  if (counted !== null && counted !== undefined) return counted;
  return rows.records.filter((row) => row.integration_id === integration_id && row.status === "NEEDS_ATTENTION").length;
}

export function needsAttentionRecords(rows: IntegrationRows, integration_id: string): ShopifyOrderRecord[] {
  return rows.records
    .filter((row) => row.integration_id === integration_id && row.status === "NEEDS_ATTENTION")
    .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at));
}

// ---- The service's answers (T66) ------------------------------------------------------------------------

/** A store as the service answered: its fields win, and the rest of the row stays */
export function replaceIntegration(rows: IntegrationRows, answer: Integration): IntegrationRows {
  return { ...rows, integrations: rows.integrations.map((row) => (row.integration_id === answer.integration_id ? { ...row, ...answer } : row)) };
}

/** A record as the service answered; a record that left NEEDS_ATTENTION leaves the list */
export function replaceRecord(rows: IntegrationRows, answer: ShopifyOrderRecord): IntegrationRows {
  return { ...rows, records: rows.records.map((row) => (row.shopify_order_record_id === answer.shopify_order_record_id ? { ...row, ...answer } : row)) };
}

/** One store's records, as the service listed them */
export function withRecords(rows: IntegrationRows, integration_id: string, records: ShopifyOrderRecord[]): IntegrationRows {
  return { ...rows, records: [...rows.records.filter((row) => row.integration_id !== integration_id), ...records] };
}
