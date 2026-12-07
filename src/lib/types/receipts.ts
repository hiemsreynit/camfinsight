import type { Currency } from "@/lib/types/financial-accounts";
import type { ReceiptDocument, ReceiptExtraction } from "@/lib/types/documents";

export type ReceiptStatus = "NEEDS_REVIEW" | "POSSIBLE_DUPLICATE" | "POSTED" | "REVERSED";

/** `receipt_lines` as the API answers them */
export type ReceiptLine = {
  receipt_line_id: string;
  description: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
  /** 1, 2, 3 … in the order sent */
  line_order: number;
};

/** A receipt as the list answers it (`lines` come with the single receipt only). Money is a number; null when not set. */
export type Receipt = {
  receipt_id: string;
  /** `RCP-{yyyy}-{seq}` */
  receipt_code: string;
  business_id: string;
  /** Null until an account or branch is set; required to post */
  branch_id: string | null;
  branch_name: string | null;
  /** varchar 50, the number printed on the receipt */
  receipt_number: string | null;
  /** varchar 100, required to post */
  vendor_name: string | null;
  receipt_date: string | null;
  business_category_id: string | null;
  category_name: string | null;
  financial_account_id: string | null;
  account_name: string | null;
  subtotal: number | null;
  tax_rate: number | null;
  tax_amount: number | null;
  /** The total */
  original_amount: number | null;
  original_currency: Currency | null;
  /** Null until posted */
  exchange_rate: number | null;
  /** Null until posted */
  usd_equivalent: number | null;
  status: ReceiptStatus;
  /** The matching transaction when POSSIBLE_DUPLICATE; null for a manager when it is outside their branch */
  duplicate_of_transaction_id: string | null;
  /** The matching unposted receipt when POSSIBLE_DUPLICATE; same redaction */
  duplicate_of_receipt_id: string | null;
  /** Set when POSTED */
  transaction_id: string | null;
  reversal_reason: string | null;
  document_id: string | null;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
};

/** The receipt as create, PUT, post, not-duplicate and reverse answer it */
export type ReceiptWithLines = Receipt & { lines: ReceiptLine[] };

export type ReconciliationState = "NOTHING_TO_RECONCILE" | "WAITING" | "MATCHED";

/** Whether the match of a POSSIBLE_DUPLICATE receipt may be shown to the caller */
export type DuplicateMatchScope = "SAME_SCOPE" | "OTHER_BRANCH";

export type ReceiptHistoryAction = "CREATED" | "UPDATED" | "NOT_DUPLICATE" | "POSTED" | "REVERSED";

export type ReceiptHistoryEntry = {
  change_log_id: string;
  action: ReceiptHistoryAction | (string & {});
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

/** `GET /receipts/{id}` */
export type ReceiptDetail = ReceiptWithLines & {
  document: ReceiptDocument | null;
  extraction: ReceiptExtraction | null;
  /** The posted transaction's `reference_number`, or its id; set when POSTED or REVERSED, else null */
  transaction_reference: string | null;
  /** Set only when POSTED; null when REVERSED and before posting */
  reconciliation_state: ReconciliationState | null;
  duplicate_match_scope: DuplicateMatchScope | null;
  /** Newest first */
  history: ReceiptHistoryEntry[];
};

export type ReceiptPage = {
  items: Receipt[];
  page: number;
  size: number;
  total_elements: number;
  total_pages: number;
};

/**
 * `GET /receipts/summary`; the USD totals are rounded to 2 decimals. `possible_duplicate.usd_total` is null when an
 * unposted non-USD receipt needed today's rate and identity-service couldn't give it: the count stays, the card shows "—".
 */
export type ReceiptSummary = {
  posted_this_month: { count: number; usd_total: number };
  possible_duplicate: { count: number; usd_total: number | null };
  needs_review: { count: number };
  waiting_to_reconcile: { count: number };
};

/** `VALIDATION_FAILED` data: `field` is the request's snake_case path, e.g. `lines[3].quantity` */
export type FieldProblemCode =
  | "REQUIRED"
  | "TOO_LONG"
  | "NEGATIVE"
  | "OUT_OF_RANGE"
  | "TOO_MANY_DIGITS"
  | "KHR_DECIMALS"
  | "INVALID"
  | "NOT_FOUND"
  | "TOO_MANY"
  | "NOT_AN_OBJECT"
  | "TOO_LARGE"
  | "TOO_EARLY";

export type FieldProblem = { field: string; problem: string; message?: string };

/** `RECEIPT_INCOMPLETE` data */
export type IncompleteProblem = "REQUIRED" | "NOT_POSITIVE";

/** One line of the receipt JSON sent on create and PUT; `line_order` is the position */
export type ReceiptLineInput = {
  description: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
};

/**
 * The `receipt` JSON of create and PUT (plan §3). Every field is optional; on PUT a missing one means null. `extraction`
 * is sent on create only (a PUT ignores it); `branch_id` counts for an owner, a manager's own branch is used.
 */
export type ReceiptInput = {
  receipt_number?: string | null;
  vendor_name?: string | null;
  receipt_date?: string | null;
  business_category_id?: string | null;
  financial_account_id?: string | null;
  branch_id?: string | null;
  subtotal?: number | null;
  tax_rate?: number | null;
  tax_amount?: number | null;
  original_amount?: number | null;
  original_currency?: Currency | null;
  lines?: ReceiptLineInput[];
  extraction?: ReceiptExtraction | null;
};
