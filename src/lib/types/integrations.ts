export type IntegrationProvider = "SHOPIFY" | "WEBILL365";

/** The four statuses exposed by the integration card; default CONNECTED */
export type IntegrationStatus = "CONNECTED" | "SYNCING" | "ERROR" | "DISCONNECTED";

export type InventoryImportStatus = "FIRST_RUNNING" | "RUNNING" | "NOT_IMPORTED" | "DONE" | "FAILED";

export type InventoryImportCounts = {
  created: number;
  existing: number;
  created_without_sku?: number | null;
  failed: number;
  no_sku?: number;
};

export type CustomerImportStatus = "RUNNING" | "DONE" | "FAILED";

/** `integrations.customer_import_counts` (jsonb-shapes.md): the last customer import's result */
export type CustomerImportCounts = {
  created: number;
  existing: number;
  failed: number;
};

export type Integration = {
  integration_id: string;
  provider: IntegrationProvider;
  /** Shopify shop ID; unique with `provider` among rows that aren't DISCONNECTED */
  external_account_id?: string | null;
  /** varchar 255 */
  shop_domain?: string | null;
  access_token_encrypted?: string | null;
  status: IntegrationStatus;
  connected_at?: string | null;
  first_connected_at?: string | null;
  last_synced_at?: string | null;
  last_error?: string | null;
  last_error_at?: string | null;
  connected_by_user_id?: string | null;
  business_id?: string | null;
  branch_id: string;
  financial_account_id?: string | null;
  inventory_import_status?: InventoryImportStatus | null;
  /** When an import last finished */
  inventory_imported_at?: string | null;
  inventory_import_counts?: InventoryImportCounts | null;
  customer_import_status?: CustomerImportStatus | null;
  customer_imported_at?: string | null;
  customer_import_counts?: CustomerImportCounts | null;
  /** From `GET /integrations`: the service counts them, because the list only holds one store's records */
  needs_attention_count?: number | null;
};

export type ShopifyRecordType = "ORDER" | "REFUND";

export type ShopifyRecordStatus = "RECEIVED" | "POSTED" | "NEEDS_ATTENTION" | "REJECTED";

export type ShopifyProblemCode =
  | "UNMATCHED_SKU"
  | "UNSUPPORTED_CURRENCY"
  | "SALE_FAILED"
  | "TOTAL_MISMATCH"
  | "PARTIAL_REFUND"
  | "ORDER_NOT_FOUND";

export type ShopifyOrderLine = {
  line_index: number;
  title: string;
  sku?: string | null;
  quantity: number;
  /** In the store's currency (numeric 15,2) */
  price: number;
  gift_card: boolean;
  unmatched: boolean;
};

export type ShopifyOrderRecord = {
  shopify_order_record_id: string;
  integration_id: string;
  record_type: ShopifyRecordType;
  external_id?: string | null;
  order_external_id: string;
  /** Null for a refund whose order isn't stored */
  order_number?: string | null;
  /** In the store's currency (numeric 15,2) */
  total_amount: number;
  /** The store's currency as Shopify sent it, which may not be USD or KHR */
  currency: string;
  processed_at: string;
  status: ShopifyRecordStatus;
  problem_code?: ShopifyProblemCode | null;
  problem_detail?: string | null;
  lines?: ShopifyOrderLine[];
  sale_id?: string | null;
  received_at: string;
  posted_at?: string | null;
  reviewed_at?: string | null;
  reviewed_by_user_id?: string | null;
  business_id?: string | null;
  branch_id?: string | null;
};

export type LinkAnswer = {
  record: ShopifyOrderRecord;
  stock_moved: boolean | null;
  other_unmatched_count: number;
  /** Asked for a SKU in the store: what happened to it (null when none was asked for) */
  sku_write: "WRITTEN" | "ALREADY_HAS_SKU" | "SCOPE" | "FAILED" | null;
};

export type RetryUnmatchedAnswer = { posted: number; waiting: number };

export type WebillConnection = {
  integration_id: string;
  status: Exclude<IntegrationStatus, "SYNCING">;
  /** `webill_credentials.client_id`, varchar 100: the "Account ID" */
  client_id: string;
  client_secret_mask: string;
  branch_id: string;
  /** varchar 50 */
  parent_account_no_usd?: string | null;
  /** varchar 50 */
  parent_account_no_khr?: string | null;
  connected_at?: string | null;
  last_error?: string | null;
  last_error_at?: string | null;
};

/** `GET /integrations/webill365`: `connection` is null for a business that never connected */
export type WebillOverview = {
  connection: WebillConnection | null;
  /** The FAILED payment updates of every credential of the business */
  needs_attention_count: number;
};

export type WebillProcessStatus = "RECEIVED" | "PROCESSED" | "FAILED";

export type WebillPaymentUpdate = {
  webill_callback_event_id: string;
  webill_bill_no?: string | null;
  received_at: string;
  amount: number;
  currency: "USD" | "KHR";
  process_status: WebillProcessStatus;
  error_message?: string | null;
};

export type WebillPanelState = "KHQR" | "NO_KHQR" | "PAID" | "NONE";

export type WebillInvoicePayment = {
  state: WebillPanelState;
  connected: boolean;
  bill_no: string | null;
  deeplink_url: string | null;
  bill_expires_at: string | null;
  can_retry: boolean;
  khqr_svg: string | null;
};
