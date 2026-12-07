import type { Currency } from "@/lib/types/financial-accounts";

/** `transaction_categories.category_type` */
export type CategoryType = "INCOME" | "EXPENSE" | "TRANSFER";

export type TransactionCategory = {
  transaction_category_id: string;
  category_name: string;
  category_type: CategoryType;
};

export type CategorisationRule = {
  rule_id: string;
  business_id: string;
  financial_account_id: string;
  match_text: string;
  transaction_category_id: string;
  is_active: boolean;
  /** True when saved from Review and fix ("Learned") */
  is_learned: boolean;
  created_by: string | null;
  created_at: string;
};

/** `statement_imports.current_step` */
export type ImportStep = "UPLOAD" | "CATEGORISE" | "REVIEW" | "RECONCILE";

export type ImportStatus = "UPLOADING" | "NEEDS_REVIEW" | "COMPLETED" | "FAILED";

export type StatementImport = {
  statement_import_id: string;
  financial_account_id: string;
  reconciliation_id: string | null;
  /** Max 255 */
  file_name: string;
  /** Bytes, at most 10 MB */
  file_size: number | null;
  file_storage_key: string | null;
  currency: Currency | null;
  period_month: string;
  statement_opening_balance: number | null;
  statement_closing_balance: number | null;
  line_count: number;
  duplicate_count: number;
  before_as_of_count: number;
  current_step: ImportStep;
  import_status: ImportStatus;
  /** Max 255, e.g. "Unsupported format" */
  failure_reason: string | null;
  imported_by: string | null;
  imported_at: string | null;
};

export type CategorySource = "AI" | "RULE" | "USER";

/** `statement_lines.review_status` */
export type LineReviewStatus = "FIXED" | "TO_CONFIRM" | "NEEDS_CATEGORY";

export type MatchStatus = "MATCHED" | "SUGGESTED" | "NEW" | "UNMATCHED";

export type MatchedRecordType = "TRANSACTION" | "INVOICE" | "BILL";

export type StatementLine = {
  statement_line_id: string;
  statement_import_id: string;
  line_date: string;
  /** Max 255, as on the statement */
  description: string;
  /** Max 50 */
  reference_number: string | null;
  /** Signed, in the account's currency */
  amount: number;
  /** Null = "No suggestion" */
  suggested_category_id: string | null;
  suggestion_confidence: number | null;
  /** The accepted category; null = none accepted */
  transaction_category_id: string | null;
  category_source: CategorySource | null;
  applied_rule_id: string | null;
  review_status: LineReviewStatus;
  is_duplicate: boolean;
  duplicate_of_line_id: string | null;
  match_status: MatchStatus;
  matched_record_type: MatchedRecordType | null;
  matched_record_id: string | null;
  unlinked_record_id: string | null;
  categorised_by: string | null;
  categorised_at: string | null;
};

export type ReconciliationStatus = "DRAFT" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF";

export type Reconciliation = {
  reconciliation_id: string;
  financial_account_id: string;
  /** The first day of the month; unique with the account */
  period_month: string;
  status: ReconciliationStatus;
  /** What the statement opened with; null when the file has none */
  statement_opening_balance?: number | null;
  statement_closing_balance: number | null;
  /** The CamFinSight closing balance */
  book_closing_balance: number | null;
  submitted_by: string | null;
  submitted_at: string | null;
  signed_off_by: string | null;
  signed_off_at: string | null;
  returned_by: string | null;
  returned_at: string | null;
  /** Required on return, at most 500 */
  return_reason: string | null;
  reopened_by: string | null;
  reopened_at: string | null;
};

export type ReconciliationLabelKind =
  | "DEACTIVATED"
  | "RETURNED"
  | "SUBMITTED"
  | "NEEDS_REVIEW"
  | "RECONCILED"
  | "TILL_BALANCED"
  | "TILL_NOT_BALANCED"
  | "NONE";

export type ReconciliationLabel = { kind: ReconciliationLabelKind; count?: number; date?: string };

export type { Currency };
