import type { Currency } from "@/lib/types/financial-accounts";
import type { PaymentMethod } from "@/lib/types/sales";

export type PaymentType = "RECEIVED" | "PAID";
export type PaymentStatus = "ACTIVE" | "REVERSED";
export type SettlementStatus = "PENDING" | "SETTLED";

export type Payment = {
  payment_id: string;
  payment_type: PaymentType;
  payment_date: string;
  /** numeric(15,2), above 0 */
  amount: number;
  currency: Currency;
  /** KHR per 1 USD, used when the payment currency differs from the document */
  exchange_rate?: number | null;
  /** numeric(15,2): the amount applied to the invoice, in the invoice's currency */
  amount_applied: number;
  payment_method: PaymentMethod;
  /** Optional, max 50 */
  reference_number?: string | null;
  payer_name?: string | null;
  notes?: string | null;
  /** Default ACTIVE */
  status: PaymentStatus;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  created_at: string;
  updated_at?: string;
  /** WeBill365 transaction ID */
  external_id?: string | null;
  /** NULL for non-WeBill payments */
  settlement_status?: SettlementStatus | null;
  financial_account_id: string;
  transaction_id?: string | null;
  invoice_id?: string | null;
  branch_id: string;
  customer_id?: string | null;
  created_by_user_id?: string | null;
};
