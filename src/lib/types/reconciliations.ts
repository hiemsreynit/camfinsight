export type ReconciliationStatus = "DRAFT" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF";

export type Reconciliation = {
  reconciliation_id: string;
  financial_account_id: string;
  /** First day of the month; unique with the account */
  period_month: string;
  /** From the file */
  statement_balance: number | null;
  /** What the statement opened with, to see whether the books held the same at the start of the month */
  statement_opening?: number | null;
  /** The statement import this month was made from, to fetch the kept statement file */
  statement_import_id?: string | null;
  status: ReconciliationStatus;
  prepared_by: string | null;
  submitted_at?: string | null;
  signed_off_by?: string | null;
  signed_off_at?: string | null;
  /** Stored as typed */
  return_note?: string | null;
  reopen_reason?: string | null;
  /** For Monthly Reports; true while SIGNED_OFF */
  is_month_reconciled: boolean;
  /** The statement */
  document_id?: string | null;
};

export type MatchStatus = "SUGGESTED" | "UNMATCHED" | "MATCHED" | "DISCREPANCY" | "ACCEPTED" | "EXCLUDED";

export type StatementLine = {
  statement_line_id: string;
  reconciliation_id: string;
  line_date: string;
  /** varchar 255 */
  description: string;
  /** With date and amount, identifies a re-imported line */
  reference_number?: string | null;
  /** Signed, in the account's currency */
  amount: number;
  match_status: MatchStatus;
  /** The matched record; at most one MATCHED line per transaction */
  transaction_id?: string | null;
  suggested_transaction_id?: string | null;
  /** True when this line created the transaction */
  created_transaction: boolean;
  suggestion_confidence?: number | null;
  /** Required for DISCREPANCY */
  flag_note?: string | null;
  /** Required for ACCEPTED */
  accept_note?: string | null;
  /** Required for EXCLUDED */
  exclude_reason?: string | null;
  /** Starts the 48-hour banner */
  imported_at: string | null;
  category_id?: string | null;
  resolved_by?: "AUTO" | "USER" | null;
  flagged_by?: string | null;
  flagged_at?: string | null;
};
