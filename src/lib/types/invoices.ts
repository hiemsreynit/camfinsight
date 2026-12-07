import type { Currency } from "@/lib/types/financial-accounts";

export type InvoiceStatus = "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERPAID" | "OVERDUE" | "CANCELLED";

export type InvoiceSource = "MANUAL" | "VOICE" | "WEBILL365" | "FILE_IMPORT" | "SHOPIFY";

/** What the invoice's KHQR asks for: the customer chooses the amount, or pays exactly the balance */
export type InvoicePaymentType = "ANY_AMOUNT" | "FIXED_AMOUNT";

export type Invoice = {
  invoice_id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  /** numeric(15,2) */
  subtotal?: number;
  /** numeric(15,2), default 0 */
  discount_amount?: number;
  /** numeric(15,2), default 0 */
  tax_amount?: number;
  currency: Currency;
  /** subtotal − discount_amount + tax_amount */
  total_amount: number;
  /** Default 0 */
  amount_paid: number;
  /** total_amount − amount_paid */
  balance_due: number;
  notes?: string | null;
  cancel_reason?: string | null;
  /** Default DRAFT */
  status: InvoiceStatus;
  /** Default MANUAL */
  source: InvoiceSource;
  /** Default ANY_AMOUNT */
  payment_type?: InvoicePaymentType;
  external_id?: string | null;
  external_payment_status?: string | null;
  created_at?: string;
  updated_at?: string;
  khqr_string?: string | null;
  deeplink_url?: string | null;
  bill_account_no?: string | null;
  bill_expires_at?: string | null;
  created_by_user_id?: string;
  branch_id: string;
  business_id?: string;
  customer_id: string;
};

export type InvoiceItem = {
  invoice_item_id: string;
  /** Required: the item's name, or what the user typed */
  description: string;
  /** numeric(12,3), above 0 */
  quantity: number;
  /** numeric(15,2), 0 or more */
  unit_price: number;
  /** quantity × unit_price */
  line_total: number;
  /** Null for a free line */
  item_id?: string | null;
  invoice_id: string;
};

export type InvoicePreview = Pick<Invoice, "invoice_id" | "invoice_number" | "invoice_date" | "due_date" | "total_amount" | "amount_paid" | "currency" | "branch_id"> & {
  /** `customers.customer_name` of the invoice's customer */
  customer_name: string;
};
