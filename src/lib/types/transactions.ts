import type { Currency } from "@/lib/types/financial-accounts";

export type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

export type TransactionSource = "AI_RECEIPT" | "BILL_PAYMENT" | "BANK_IMPORT" | "CORRECTION" | "REVERSAL" | "MANUAL" | "SALE" | "PAYMENT";

export type Transaction = {
  transaction_id: string;
  business_id: string;
  branch_id: string | null;
  /** varchar 50, optional */
  reference_number?: string | null;
  transaction_date: string;
  /** varchar 255 */
  description?: string | null;
  transaction_type: TransactionType;
  /** A transfer leg's way: OUT of this account (a till's cash deposited) or IN (the bank receiving it) */
  direction?: "IN" | "OUT";
  financial_account_id: string;
  /** Uncategorised until categorised */
  category_id: string;
  original_amount: number;
  original_currency: Currency;
  exchange_rate: number;
  /** original_amount converted to USD */
  usd_equivalent: number;
  source: TransactionSource;
  /** Null for a cash account */
  reconciliation_status?: "UNRECONCILED" | "MATCHED" | null;
  rule_id?: string | null;
  /** The transaction this one reverses */
  reverses_transaction_id?: string | null;
  created_at: string;
};

export type CategoryType = "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED";

export type BusinessCategory = {
  business_category_id: string;
  /** Varchar 50 */
  category_name: string;
  category_type: CategoryType;
  /** Default true */
  is_active: boolean;
};

/** `transactions.reconciliation_status` */
export type TransactionReconciliationStatus = "MATCHED" | "NEEDS_REVIEW" | "UNMATCHED";

export type TransactionRow = {
  transaction_id: string;
  business_id: string;
  financial_account_id: string;
  /** The account's branch when posted; null for business-wide */
  branch_id: string | null;
  transaction_date: string;
  /** Max 255 */
  description: string;
  /** Max 50, the bank reference */
  reference_number: string | null;
  /** Signed: + money in, − money out, in the account's currency */
  amount: number;
  currency: Currency;
  exchange_rate: number;
  /** Computed at posting, never typed */
  usd_equivalent: number;
  transaction_category_id: string | null;
  statement_line_id: string | null;
  reconciliation_status: TransactionReconciliationStatus;
  created_at: string;
};
