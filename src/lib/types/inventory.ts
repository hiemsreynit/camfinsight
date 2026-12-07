export type ItemCategory = {
  item_category_id: string;
  item_category_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  business_id: string;
};

export type Unit = {
  unit_id: string;
  unit_name: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  business_id: string;
};

export type Item = {
  item_id: string;
  /** Max 100 */
  item_name: string;
  sku?: string | null;
  selling_price: number;
  cost_price: number;
  /** numeric(12,3); empty means no low-stock alert */
  minimum_stock?: number | null;
  /** Default false: every quantity is a whole number */
  /** List responses may omit this field; detail responses include it. */
  allows_decimals?: boolean;
  /** Default true */
  is_active: boolean;
  /** List responses may omit timestamps; detail responses include them. */
  created_at?: string;
  updated_at?: string;
  item_category_id: string;
  unit_id: string;
  business_id: string;
  /** Where the item came from: linked to a Shopify product, or made here (also by file import) */
  source?: "SHOPIFY" | "MANUAL";
};

export type ItemStock = {
  item_stock_id: string;
  quantity: number;
  branch_id: string;
  item_id: string;
};

export type MovementType = "INITIAL" | "SALE" | "INVOICE_SENT" | "INVOICE_CANCELLED" | "REFUND" | "ADJUSTMENT" | "TRANSFER";

export type StockMovement = {
  movement_id: string;
  movement_type: MovementType;
  /** + stock in, − stock out */
  quantity_change: number;
  /** Stock after this movement, also written to `item_stocks.quantity` */
  quantity_after: number;
  /** The `stock_adjustment_id`, or the `sale_id` of a SALE or REFUND (no FK) */
  reference_id?: string | null;
  created_at: string;
  branch_id: string;
  item_id: string;
  /** From the movements API: the sale or invoice number, and who made the change */
  reference_label?: string | null;
  by_name?: string | null;
};

export type AdjustmentType = "INITIAL_STOCK" | "STOCK_INCREASE" | "STOCK_DECREASE" | "STOCK_CORRECTION";

export type StockAdjustment = {
  stock_adjustment_id: string;
  adjustment_type: AdjustmentType;
  quantity: number;
  reason?: string | null;
  adjusted_at: string;
  user_id: string;
  item_id: string;
  branch_id: string;
};
