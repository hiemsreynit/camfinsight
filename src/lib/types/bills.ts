import type { Currency } from "@/lib/types/financial-accounts";

export type BillStatus = "DRAFT" | "OPEN" | "PARTIALLY_PAID" | "OVERDUE" | "PAID" | "CANCELLED";

export type Bill = {
  bill_id: string;
  business_id: string;
  branch_id: string;
  bill_number?: string | null;
  /** varchar 100, free text */
  supplier_name: string;
  bill_date?: string | null;
  /** Required unless DRAFT; on or after `bill_date` */
  due_date?: string | null;
  /** Required unless DRAFT; a Manager may use Uncategorised */
  category_id?: string | null;
  subtotal: number;
  /** Percent, e.g. 10 */
  tax_rate: number;
  /** Rounds half up */
  tax_amount: number;
  total_amount: number;
  /** total_amount minus active payments, in the bill's currency; 0 when CANCELLED */
  balance_due: number;
  currency: Currency;
  exchange_rate: number;
  /** total_amount in USD */
  usd_equivalent: number;
  status: BillStatus;
  cancel_reason?: string | null;
  cancelled_by?: string | null;
  cancelled_at?: string | null;
  document_id?: string | null;
  /** Storage key returned by the authenticated finance attachment API. */
  attachment?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

/** Fields supplied by GET /financial-records/bills; detail-only fields are intentionally absent. */
export type BillListRow = {
  bill_id: string;
  bill_number: string | null;
  supplier_name: string;
  bill_date: string | null;
  due_date: string | null;
  category_id: string | null;
  branch_id: string;
  total_amount: number;
  balance_due: number;
  currency: Currency;
  exchange_rate: number;
  usd_equivalent: number;
  status: BillStatus;
};

export type BillLine = {
  bill_line_id: string;
  bill_id: string;
  /** varchar 200 */
  description: string;
  quantity: number;
  unit_price: number;
  /** quantity × unit_price */
  amount: number;
};

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "WALLET" | "CHEQUE";

export type BillPayment = {
  bill_payment_id: string;
  bill_id: string;
  financial_account_id: string;
  /** The posted expense */
  transaction_id: string;
  payment_date: string;
  original_amount: number;
  original_currency: Currency;
  exchange_rate: number;
  usd_equivalent: number;
  payment_method: PaymentMethod;
  /** varchar 50 */
  reference_number?: string | null;
  status: "ACTIVE" | "REVERSED";
  reversal_reason?: string | null;
  reversed_by?: string | null;
  reversed_at?: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};
