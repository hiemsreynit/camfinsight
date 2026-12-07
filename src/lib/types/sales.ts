import type { Currency } from "@/lib/types/financial-accounts";

export type SaleSource = "WALK_IN" | "POS" | "SHOPIFY" | "WEBILL365" | "FILE_IMPORT";

export type PaymentMethod = "CASH" | "KHQR" | "ABA" | "WING" | "CARD" | "OTHER";

export type SaleStatus = "COMPLETED" | "REVERSED";

export type Sale = {
  sale_id: string;
  sale_reference?: string | null;
  source: SaleSource;
  sale_date: string;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  /** subtotal − discount_amount + tax_amount */
  total_amount: number;
  currency: Currency;
  payment_method: PaymentMethod;
  /** Default COMPLETED */
  status: SaleStatus;
  reversed_at?: string | null;
  reverse_reason?: string | null;
  created_at: string;
  financial_account_id: string;
  /** Null for the system sources (POS, Shopify, WeBill365, file import) */
  recorded_by_user_id?: string | null;
  reversed_by_user_id?: string | null;
  transaction_id: string;
  branch_id: string;
};

export type SaleItem = {
  sale_item_id: string;
  item_id: string;
  sale_id: string;
  /** numeric(12,3), > 0 */
  quantity_sold: number;
  unit_price: number;
  /** The item's `cost_price` when the sale was recorded (USD) */
  unit_cost: number;
  /** quantity_sold × unit_price */
  line_total: number;
};
