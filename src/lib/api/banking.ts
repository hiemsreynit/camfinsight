import "server-only";

import { api } from "./client";
import { normalizeStorageUrl } from "./gateway";

/* ─── Shared Pagination Envelope ─────────────────────────────────────────── */

export type PageResponse<T> = {
  items?: T[];
  content?: T[];
  page?: number;
  size?: number;
  total_elements?: number;
  total_pages?: number;
  has_next?: boolean;
  has_previous?: boolean;
};

export function extractPageItems<T>(res: PageResponse<T> | T[] | null | undefined): T[] {
  if (!res) throw new Error("The banking API returned an invalid page response.");
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.items)) return res.items;
  if (Array.isArray(res.content)) return res.content;
  throw new Error("The banking API page response did not include items or content.");
}

function buildQuery(params?: Record<string, string | number | boolean | null | undefined>): string {
  if (!params) return "";
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== "") {
      qs.set(key, String(val));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

/* ─── 1. Financial Accounts (/api/v1/bank-statements/accounts) ───────────── */

export type BackendAccountType = "CASH_TILL" | "BANK_ACCOUNT" | "MOBILE_WALLET";
export type BackendCurrency = "USD" | "KHR";

export type AccountRequest = {
  account_name: string;
  account_type: BackendAccountType;
  currency: BackendCurrency;
  starting_balance?: number;
  is_business_wide?: boolean;
  branch_id?: string | null;
};

export type AccountResponse = {
  financial_account_id: string;
  account_name: string;
  account_type: BackendAccountType;
  currency: BackendCurrency;
  starting_balance: number;
  current_balance: number;
  is_business_wide: boolean;
  is_active: boolean;
  branch_id?: string | null;
  created_at?: string;
};

export type AccountSummary = {
  total_cash_usd?: number;
  totals_by_type?: Record<string, number>;
  usd_accounts_total?: number;
  khr_accounts_total?: number;
  uncategorized_transactions?: number;
  unreconciled_lines?: number;
};

export const listBankAccounts = (params?: { branchId?: string; status?: "ACTIVE" | "INACTIVE" }) =>
  api<AccountResponse[]>(`/bank-statements/accounts${buildQuery(params)}`);

export const createBankAccount = (body: AccountRequest) =>
  api<AccountResponse>("/bank-statements/accounts", { method: "POST", body });

export const getBankAccountsSummary = (params?: { branchId?: string }) =>
  api<AccountSummary>(`/bank-statements/accounts/summary${buildQuery(params)}`);

export const getBankAccount = (accountId: string) =>
  api<AccountResponse>(`/bank-statements/accounts/${encodeURIComponent(accountId)}`);

export const updateBankAccount = (accountId: string, body: AccountRequest) =>
  api<AccountResponse>(`/bank-statements/accounts/${encodeURIComponent(accountId)}`, { method: "PUT", body });

export const deactivateBankAccount = (accountId: string) =>
  api<AccountResponse>(`/bank-statements/accounts/${encodeURIComponent(accountId)}/deactivate`, { method: "PATCH" });

export const activateBankAccount = (accountId: string) =>
  api<AccountResponse>(`/bank-statements/accounts/${encodeURIComponent(accountId)}/activate`, { method: "PATCH" });

/* ─── 2. Bank Statements (/api/v1/bank-statements/imports & lines) ───────── */

export type BackendReconciliationState =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "RETURNED"
  | "SIGNED_OFF";

export type StatementImportRow = {
  import_job_id: string;
  financial_account_id: string;
  account_name?: string;
  branch_id?: string | null;
  period_start?: string | null;
  period_end?: string | null;
  received_at?: string;
  records_total?: number;
  matched_count?: number;
  unmatched_count?: number;
  discrepancy_count?: number;
  duplicate_count?: number;
  reconciliation_id?: string | null;
  reconciliation_state?: BackendReconciliationState;
};

export type BackendLineReconciliationStatus = "MATCHED" | "UNMATCHED" | "DISCREPANCY";
export type BackendSuggestionStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export type LineResponse = {
  bank_transaction_id: string;
  transaction_date: string;
  description: string;
  amount: number;
  reference_number?: string | null;
  balance?: number | null;
  currency?: BackendCurrency;
  reconciliation_status: BackendLineReconciliationStatus;
  suggestion_status?: BackendSuggestionStatus | null;
  is_exception?: boolean;
  exception_note?: string | null;
  is_duplicate?: boolean;
  is_excluded?: boolean;
  financial_account_id: string;
  import_job_id: string;
  matched_transaction_id?: string | null;
  suggested_transaction_id?: string | null;
  branch_id?: string | null;
  /** The category chosen for a line that has no record yet; it is used when the statement is posted */
  business_category_id?: string | null;
};

export type PostStatementRequest = {
  rejected_line_ids?: string[];
  branch_id?: string | null;
};

export type PostStatementResult = {
  posted_count?: number;
  matched_count?: number;
  excluded_count?: number;
  rejected_count?: number;
};

export type PostLineRequest = {
  create_new: boolean;
  branch_id?: string | null;
  business_category_id?: string | null;
};

export type MatchRequest = {
  transaction_id: string;
};

export type BackendPaymentMethod = "CASH" | "BANK" | "EWALLET" | "KHQR" | "CHEQUE" | "OTHER";

export type LinkBillRequest = {
  bill_id: string;
  payment_method: BackendPaymentMethod;
};

export type ExceptionRequest = {
  exception_note: string;
};

export type AdjustRequest = {
  branch_id?: string | null;
  business_category_id: string;
};

export const listStatementImports = (params?: {
  financialAccountId?: string;
  page?: number;
  size?: number;
  sort?: string;
}) => api<PageResponse<StatementImportRow>>(`/bank-statements/imports${buildQuery(params)}`);

export const listStatementLines = (
  importJobId: string,
  params?: { page?: number; size?: number; sort?: string },
) =>
  api<PageResponse<LineResponse>>(
    `/bank-statements/imports/${encodeURIComponent(importJobId)}/lines${buildQuery(params)}`,
  );

export const postStatementImportLines = (importJobId: string, body?: PostStatementRequest) =>
  api<PostStatementResult>(`/bank-statements/imports/${encodeURIComponent(importJobId)}/post`, {
    method: "POST",
    body: body ?? {},
  });

export const postSingleStatementLine = (lineId: string, body: PostLineRequest) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/post`, {
    method: "POST",
    body,
  });

export const matchStatementLine = (lineId: string, body: MatchRequest) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/match`, {
    method: "POST",
    body,
  });

/** Keeps the category of a line that has no record yet. Books nothing: the record is created when the statement is posted. */
export const setStatementLineCategory = (lineId: string, body: { business_category_id: string | null }) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/category`, { method: "PUT", body });

export const unmatchStatementLine = (lineId: string) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/unmatch`, {
    method: "POST",
  });

export const rejectStatementLineSuggestion = (lineId: string) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/reject-suggestion`, {
    method: "POST",
  });

export const linkStatementLineToBill = (lineId: string, body: LinkBillRequest) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/link-bill`, {
    method: "POST",
    body,
  });

export const excludeStatementLine = (lineId: string) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/exclude`, {
    method: "POST",
  });

export const restoreExcludedStatementLine = (lineId: string) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/exclude`, {
    method: "DELETE",
  });

export const flagStatementLineException = (lineId: string, body: ExceptionRequest) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/exception`, {
    method: "POST",
    body,
  });

export const clearStatementLineException = (lineId: string) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/exception`, {
    method: "DELETE",
  });

export const adjustStatementLineDiscrepancy = (lineId: string, body: AdjustRequest) =>
  api<LineResponse>(`/bank-statements/lines/${encodeURIComponent(lineId)}/adjust`, {
    method: "POST",
    body,
  });

/* ─── 3. Transactions & Transfers (/api/v1/bank-statements/transactions) ─── */

/** finance-service `TransactionType`: INCOME raises a balance, EXPENSE lowers it (INFLOW / OUTFLOW were an early draft) */
export type BackendTransactionType = "INCOME" | "EXPENSE";
export type BackendTransactionStatus = "DRAFT" | "POSTED" | "REVERSED";
/** finance-service `TransactionSource` */
export type BackendTransactionSource =
  | "MANUAL_ENTRY"
  | "BANK_IMPORT"
  | "AI_RECEIPT"
  | "FILE_IMPORT"
  | "SALE"
  | "PAYMENT"
  | "WEBHOOK";

/** True for money leaving an account. Also reads the early draft's OUTFLOW, in case an older service still sends it. */
export const isOutgoing = (type: string | null | undefined) => type === "EXPENSE" || type === "OUTFLOW";

/** True for a transaction created from an imported bank statement */
export const isStatementImport = (source: string | null | undefined) =>
  source === "BANK_IMPORT" || source === "FILE_IMPORT" || source === "STATEMENT_IMPORT";
export type BackendCategorySource = "MANUAL" | "AI_SUGGESTED" | "RULE_BASED";
export type BackendCategoryType = "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED";

export type TransactionRequest = {
  financial_account_id: string;
  transaction_type: BackendTransactionType;
  amount: number;
  transaction_date: string;
  description: string;
  counterparty?: string | null;
  reference_number?: string | null;
  attachment_url?: string | null;
  branch_id?: string | null;
  business_category_id?: string | null;
  post_immediately?: boolean;
};

export type TransactionDetailsRequest = {
  description?: string | null;
  counterparty?: string | null;
  attachment_url?: string | null;
  business_category_id?: string | null;
};

export type ReverseRequest = {
  reason: string;
};

export type CategorizeRequest = {
  transaction_ids: string[];
  business_category_id: string;
};

export type TransactionResponse = {
  transaction_id: string;
  transaction_type: BackendTransactionType;
  original_amount: number;
  original_currency: BackendCurrency;
  exchange_rate?: number;
  usd_equivalent?: number;
  transaction_date: string;
  description: string;
  /** What finance-service answers with */
  counterparty_name?: string | null;
  reference_number?: string | null;
  status: BackendTransactionStatus;
  source: BackendTransactionSource;
  category_source?: BackendCategorySource | null;
  attachment_url?: string | null;
  reversal_reason?: string | null;
  reversed_at?: string | null;
  transfer_group_id?: string | null;
  financial_account_id: string;
  account_name?: string;
  branch_id?: string | null;
  business_category_id?: string | null;
  category_name?: string | null;
  category_type?: BackendCategoryType | null;
  created_by_user_id?: string | null;
  reversed_by_user_id?: string | null;
  reconciled?: boolean;
  created_at?: string;
};

export type TransferRequest = {
  from_account_id: string;
  to_account_id: string;
  amount: number;
  to_amount?: number;
  exchange_rate?: number;
  transaction_date: string;
  description?: string | null;
  reference_number?: string | null;
  branch_id?: string | null;
};

export type TransferResponse = {
  transfer_group_id: string;
  outflow?: TransactionResponse;
  inflow?: TransactionResponse;
};

export const listBankTransactions = (params?: {
  financialAccountId?: string;
  transactionType?: BackendTransactionType;
  status?: BackendTransactionStatus;
  source?: BackendTransactionSource;
  businessCategoryId?: string;
  categoryType?: BackendCategoryType;
  categorySource?: BackendCategorySource;
  from?: string;
  to?: string;
  search?: string;
  branchId?: string;
  page?: number;
  size?: number;
  sort?: string;
}) => api<PageResponse<TransactionResponse>>(`/bank-statements/transactions${buildQuery(params)}`);

/** One transaction, e.g. the expense a possible-duplicate receipt matches */
export const getBankTransaction = (transactionId: string) =>
  api<TransactionResponse>(`/bank-statements/transactions/${encodeURIComponent(transactionId)}`);

export const deleteDraftTransaction = (transactionId: string) =>
  api<void>(`/bank-statements/transactions/${encodeURIComponent(transactionId)}`, {
    method: "DELETE",
  });

export const postDraftTransaction = (transactionId: string) =>
  api<TransactionResponse>(
    `/bank-statements/transactions/${encodeURIComponent(transactionId)}/post`,
    { method: "POST" },
  );

export const reverseTransaction = (transactionId: string, body: ReverseRequest) =>
  api<TransactionResponse>(
    `/bank-statements/transactions/${encodeURIComponent(transactionId)}/reverse`,
    { method: "POST", body },
  );

export const categorizeTransactions = (body: CategorizeRequest) =>
  api<number>("/bank-statements/transactions/categorize", { method: "POST", body });

/* ─── 4. Category Rules (/api/v1/bank-statements/category-rules) ─────────── */

export type BackendRuleMatchType = "CONTAINS" | "STARTS_WITH" | "EQUALS";

export type RuleRequest = {
  match_type: BackendRuleMatchType;
  match_text: string;
  business_category_id: string;
  apply_to_existing?: boolean;
};

export type RuleResponse = {
  business_category_rule_id: string;
  match_type: BackendRuleMatchType;
  match_text: string;
  is_active: boolean;
  business_category_id: string;
  category_name?: string;
  created_by_user_id?: string | null;
  created_at?: string;
  applied_count?: number;
};

export const listCategoryRules = () => api<RuleResponse[]>("/bank-statements/category-rules");

export const createCategoryRule = (body: RuleRequest) =>
  api<RuleResponse>("/bank-statements/category-rules", { method: "POST", body });

export const updateCategoryRule = (ruleId: string, body: RuleRequest) =>
  api<RuleResponse>(`/bank-statements/category-rules/${encodeURIComponent(ruleId)}`, {
    method: "PUT",
    body,
  });

export const deleteCategoryRule = (ruleId: string) =>
  api<void>(`/bank-statements/category-rules/${encodeURIComponent(ruleId)}`, {
    method: "DELETE",
  });

export const activateCategoryRule = (ruleId: string) =>
  api<RuleResponse>(`/bank-statements/category-rules/${encodeURIComponent(ruleId)}/activate`, {
    method: "PATCH",
  });

export const deactivateCategoryRule = (ruleId: string) =>
  api<RuleResponse>(`/bank-statements/category-rules/${encodeURIComponent(ruleId)}/deactivate`, {
    method: "PATCH",
  });

/* ─── 5. Bank Reconciliations (/api/v1/financial-records/reconciliations) ── */

export type BackendReconciliationStatus =
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "RETURNED"
  | "SIGNED_OFF";

/** The statement is picked by `import_job_id` alone: the account, period and balances default to the import's own. */
export type ReconciliationStartRequest = {
  import_job_id: string;
  financial_account_id?: string;
  period_start?: string;
  period_end?: string;
  statement_opening_balance?: number;
  statement_closing_balance?: number;
};

export type ReconciliationBalancesRequest = {
  statement_opening_balance: number;
  statement_closing_balance: number;
};

export type ReconciliationReturnRequest = {
  review_note: string;
};

export type ReconciliationRow = {
  reconciliation_id: string;
  financial_account_id: string;
  account_name?: string;
  import_job_id: string;
  period_start: string;
  period_end: string;
  statement_opening_balance: number;
  statement_closing_balance: number;
  system_closing_balance?: number;
  difference?: number;
  status: BackendReconciliationStatus;
  is_month_reconciled?: boolean;
  review_note?: string | null;
  reconciled_by_user_id?: string | null;
  /** What finance-service sends: the user who prepared the reconciliation */
  prepared_by_user_id?: string | null;
  signed_off_by_user_id?: string | null;
  submitted_at?: string | null;
  signed_off_at?: string | null;
  created_at?: string;
};

export type ReconciliationDetail = ReconciliationRow & {
  matched_count?: number;
  unmatched_count?: number;
  discrepancy_count?: number;
  exception_count?: number;
  excluded_count?: number;
  duplicate_count?: number;
  lines?: LineResponse[];
};

export const listReconciliations = (params?: {
  financialAccountId?: string;
  status?: BackendReconciliationStatus;
  page?: number;
  size?: number;
  sort?: string;
}) => api<PageResponse<ReconciliationRow>>(`/financial-records/reconciliations${buildQuery(params)}`);

export const startReconciliation = (body: ReconciliationStartRequest) =>
  api<ReconciliationDetail>("/financial-records/reconciliations", { method: "POST", body });

export const getReconciliationDetail = (reconciliationId: string) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}`,
  );

export const updateReconciliationBalances = (
  reconciliationId: string,
  body: ReconciliationBalancesRequest,
) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}`,
    { method: "PUT", body },
  );

export const submitReconciliation = (reconciliationId: string) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/submit`,
    { method: "POST" },
  );

export const signOffReconciliation = (reconciliationId: string) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/sign-off`,
    { method: "POST" },
  );

export const reopenReconciliation = (reconciliationId: string, body: { reopen_reason: string }) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/reopen`,
    { method: "POST", body },
  );

export const fixReconciliation = (reconciliationId: string) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/fix`,
    { method: "POST" },
  );

export const returnReconciliation = (
  reconciliationId: string,
  body: ReconciliationReturnRequest,
) =>
  api<ReconciliationDetail>(
    `/financial-records/reconciliations/${encodeURIComponent(reconciliationId)}/return`,
    { method: "POST", body },
  );

/* ─── 6. Categories (/api/v1/financial-records/categories) ───────────────── */

export type CategoryRequest = {
  category_name: string;
  category_type: "INCOME" | "EXPENSE" | "TRANSFER";
  description?: string | null;
};

export type CategoryRequestNotification = {
  requested_name: string;
  category_type: "INCOME" | "EXPENSE" | "TRANSFER";
  note?: string | null;
};

export type CategoryResponse = {
  business_category_id: string;
  category_name: string;
  category_type: BackendCategoryType;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
  used_by_transactions?: number;
  used_by_bills?: number;
  used_by_receipts?: number;
  used_by_rules?: number;
};

export const listFinancialCategories = (params?: {
  type?: BackendCategoryType;
  status?: "ACTIVE" | "INACTIVE";
}) => api<CategoryResponse[]>(`/financial-records/categories${buildQuery(params)}`);

export const createFinancialCategory = (body: CategoryRequest) =>
  api<CategoryResponse>("/financial-records/categories", { method: "POST", body });

export const updateFinancialCategory = (categoryId: string, body: CategoryRequest) =>
  api<CategoryResponse>(`/financial-records/categories/${encodeURIComponent(categoryId)}`, {
    method: "PUT",
    body,
  });

export const deleteFinancialCategory = (categoryId: string) =>
  api<void>(`/financial-records/categories/${encodeURIComponent(categoryId)}`, {
    method: "DELETE",
  });

export const activateFinancialCategory = (categoryId: string) =>
  api<CategoryResponse>(
    `/financial-records/categories/${encodeURIComponent(categoryId)}/activate`,
    { method: "PATCH" },
  );

export const deactivateFinancialCategory = (categoryId: string) =>
  api<CategoryResponse>(
    `/financial-records/categories/${encodeURIComponent(categoryId)}/deactivate`,
    { method: "PATCH" },
  );

/* ─── 7. AI Service — Statement Import & Category Suggestion (/api/v1/ai/*) ── */

export type SuggestItemInput = {
  item_id: string;
  record_type: "TRANSACTION" | "RECEIPT" | "BILL";
  transaction_type: "INCOME" | "EXPENSE";
  description: string;
  counterparty_name?: string | null;
  original_amount?: string | number | null;
  original_currency?: BackendCurrency | null;
  item_descriptions?: string[];
};

export type SuggestCategoryInput = {
  business_category_id: string;
  category_name: string;
  category_type: BackendCategoryType;
  is_active?: boolean;
};

export type SuggestRuleInput = {
  business_category_rule_id: string;
  business_category_id: string;
  match_type: BackendRuleMatchType;
  match_text: string;
  is_active?: boolean;
};

export type CategorizedExampleInput = {
  description: string;
  business_category_id: string;
};

export type CategorySuggestRequest = {
  items: SuggestItemInput[];
  categories: SuggestCategoryInput[];
  rules?: SuggestRuleInput[];
  history?: CategorizedExampleInput[];
};

export type CategorySuggestionItem = {
  item_id: string;
  business_category_id: string | null;
  category_name?: string | null;
  category_source: "RULE" | "SAME_DESCRIPTION" | "AI_SUGGESTION" | null;
  business_category_rule_id?: string | null;
  reason: string;
};

export type CategorySuggestResponse = {
  suggestions: CategorySuggestionItem[];
};

export type StatementExtractionIssue = {
  code?: string;
  severity?: "BLOCKING" | "WARNING";
  message: string;
  field?: string | null;
};

export type CapturedStatementTransaction = {
  line_index: number;
  transaction_date: string;
  transaction_time?: string | null;
  description: string;
  reference_number?: string | null;
  transaction_type?: "INCOME" | "EXPENSE" | null;
  original_amount?: string | number | null;
  original_currency?: BackendCurrency | null;
  balance_after?: string | number | null;
  balance_verified: boolean;
  confidence?: number | null;
  issues?: StatementExtractionIssue[];
};

export type StatementCaptureDraft = {
  review_status?: "NEEDS_REVIEW";
  engine: string;
  ocr_model: string;
  currency?: BackendCurrency | null;
  opening_balance?: string | null;
  closing_balance?: string | null;
  balance_check: string;
  total_income: string;
  total_expense: string;
  transactions: CapturedStatementTransaction[];
  issues?: StatementExtractionIssue[];
  raw_lines?: unknown[];
};

export type CleanupRowInput = CapturedStatementTransaction & {
  row_id: string;
};

export type CleanupRequest = {
  transactions: CleanupRowInput[];
};

export type CleanedStatementTransaction = {
  row_id: string;
  original: CapturedStatementTransaction;
  description: string;
  counterparty_name?: string | null;
  payment_method?: "KHQR" | "CARD" | "CASH" | null;
  duplicate?: {
    duplicate_of: string;
    strength: "STRONG" | "POSSIBLE";
    evidence: string;
  } | null;
  issues?: StatementExtractionIssue[];
};

export type CleanupResponse = {
  review_status?: "NEEDS_REVIEW";
  transactions: CleanedStatementTransaction[];
  strong_duplicates: number;
  possible_duplicates: number;
};

export type ValidationRowInput = CleanupRowInput & {
  counterparty_name?: string | null;
  branch_id?: string | null;
  business_category_id?: string | null;
  confirmed_not_duplicate?: boolean;
  selected_match?: { kind: "TRANSACTION" | "INVOICE" | "BILL"; record_id: string } | null;
};

export type ValidateRequest = {
  account: {
    financial_account_id: string;
    account_type: BackendAccountType;
    currency: BackendCurrency;
    branch_id?: string | null;
    is_business_wide: boolean;
    is_active: boolean;
  };
  active_branch_ids: string[];
  rows: ValidationRowInput[];
  imported_lines?: unknown[];
  existing_transactions?: unknown[];
  open_invoices?: unknown[];
  open_bills?: unknown[];
  categories?: unknown[];
  known_counterparties?: unknown[];
};

export type ValidatedStatementRow = {
  row_id: string;
  label: "INVALID" | "DUPLICATED" | "INCONSISTENT" | "MATCHED" | "UNMATCHED";
  can_post: boolean;
  match?: {
    kind: "TRANSACTION" | "INVOICE" | "BILL";
    record_id: string;
    level: "STRONG" | "POSSIBLE";
    amount_difference: string;
    date_difference_days: number;
    is_draft: boolean;
    is_transfer: boolean;
    partial_payment: boolean;
    matched_on: string[];
    selected_by_reviewer: boolean;
  } | null;
  candidates?: unknown[];
  duplicate?: unknown | null;
  possible_reversal_of?: string | null;
  refund_evidence?: unknown[];
  issues?: StatementExtractionIssue[];
};

export type ValidateResponse = {
  review_status?: "NEEDS_REVIEW";
  account_issues?: StatementExtractionIssue[];
  data_warnings?: StatementExtractionIssue[];
  bank_imports_without_lines?: string[];
  rows: ValidatedStatementRow[];
  counts: {
    invalid: number;
    duplicated: number;
    inconsistent: number;
    matched: number;
    unmatched: number;
  };
  postable_rows: number;
};

export type AiJobStatusResponse = {
  job_id: string;
  kind: "voice_transcription" | "voice_draft";
  status: "pending" | "running" | "succeeded" | "failed" | "cancelled";
  created_at: string;
  result?: Record<string, unknown> | null;
  error?: string | null;
};

export const suggestCategories = (body: CategorySuggestRequest) =>
  api<CategorySuggestResponse>("/ai/categories/suggest", { method: "POST", body });

export const captureBankStatement = (file: File | Blob) => {
  const form = new FormData();
  form.append("file", file);
  return api<StatementCaptureDraft>("/ai/import/capture", { method: "POST", body: form });
};

export const cleanupCapturedStatement = (body: CleanupRequest) =>
  api<CleanupResponse>("/ai/import/cleanup", { method: "POST", body });

export const validateStatementRows = (body: ValidateRequest) =>
  api<ValidateResponse>("/ai/import/validate", { method: "POST", body });

/** One reviewed statement row to save: amount positive = money in, negative = money out */
export type SubmitStatementLine = {
  transaction_date: string;
  description: string;
  amount: number;
  reference_number?: string | null;
  balance?: number | null;
  currency?: BackendCurrency | null;
};

export type SubmitStatementResponse = { import_job_id: string; records_total: number; duplicates: number; suggestions: number };

/** POST /ai/import/submit: ai-service saves the rows as a new statement of the account in finance-service */
export const submitStatement = (body: { financial_account_id: string; lines: SubmitStatementLine[] }) =>
  api<SubmitStatementResponse>("/ai/import/submit", { method: "POST", body });

/** Keeps the uploaded statement file with its import, so the reconciliation of that month can show it */
export const attachStatementFile = (importJobId: string, formData: FormData) =>
  api<{ file_name: string }>(`/bank-statements/imports/${encodeURIComponent(importJobId)}/file`, { method: "POST", body: formData });

/** The kept statement file of an import: its name and a temporary download link */
export const getStatementFile = async (importJobId: string) => {
  const file = await api<{ file_name: string; url: string }>(`/bank-statements/imports/${encodeURIComponent(importJobId)}/file`);
  return { ...file, url: normalizeStorageUrl(file.url) ?? file.url };
};

export const getAiJob = (jobId: string) =>
  api<AiJobStatusResponse>(`/ai/jobs/${encodeURIComponent(jobId)}`);

export const cancelAiJob = (jobId: string) =>
  api<void>(`/ai/jobs/${encodeURIComponent(jobId)}`, { method: "DELETE" });
