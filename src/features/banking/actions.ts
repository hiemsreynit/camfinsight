"use server";

import { withAiCategorySuggestions } from "./ai-category-suggestions";
import {
  type AccountResponse,
  type AccountSummary,
  type AdjustRequest,
  type AiJobStatusResponse,
  type BackendPaymentMethod,
  type BackendRuleMatchType,
  type CategoryResponse,
  type CategorySuggestRequest,
  type CategorySuggestResponse,
  type CleanupRequest,
  type CleanupResponse,
  type ExceptionRequest,
  type LineResponse,
  type ReconciliationDetail,
  type ReconciliationRow,
  type RuleResponse,
  type StatementCaptureDraft,
  type StatementImportRow,
  type TransactionResponse,
  type ValidateRequest,
  type ValidateResponse,
  activateBankAccount,
  activateCategoryRule,
  activateFinancialCategory,
  adjustStatementLineDiscrepancy,
  cancelAiJob,
  captureBankStatement,
  categorizeTransactions,
  cleanupCapturedStatement,
  clearStatementLineException,
  createBankAccount,
  createCategoryRule,
  createFinancialCategory,
  deactivateBankAccount,
  deactivateCategoryRule,
  deactivateFinancialCategory,
  deleteCategoryRule,
  deleteDraftTransaction,
  deleteFinancialCategory,
  excludeStatementLine,
  extractPageItems,
  flagStatementLineException,
  getAiJob,
  getBankAccountsSummary,
  getBankTransaction,
  getReconciliationDetail,
  startReconciliation,
  linkStatementLineToBill,
  listBankAccounts,
  listBankTransactions,
  submitStatement,
  attachStatementFile,
  getStatementFile,
  type SubmitStatementLine,
  type SubmitStatementResponse,
  isOutgoing,
  isStatementImport,
  listCategoryRules,
  listFinancialCategories,
  listReconciliations,
  listStatementImports,
  listStatementLines,
  matchStatementLine,
  postDraftTransaction,
  postSingleStatementLine,
  postStatementImportLines,
  setStatementLineCategory,
  rejectStatementLineSuggestion,
  restoreExcludedStatementLine,
  returnReconciliation,
  reopenReconciliation,
  fixReconciliation,
  reverseTransaction,
  signOffReconciliation,
  submitReconciliation,
  suggestCategories,
  unmatchStatementLine,
  updateBankAccount,
  updateCategoryRule,
  updateFinancialCategory,
  updateReconciliationBalances,
  validateStatementRows,
} from "@/lib/api/banking";
import { ApiError } from "@/lib/api/client";

const CATEGORY_COLORS = [
  "#2563EB",
  "#16A34A",
  "#D97706",
  "#9333EA",
  "#DC2626",
  "#0891B2",
  "#4F46E5",
  "#EA580C",
  "#0D9488",
  "#DB2777",
];
import type {
  CategorisationRule,
  CategoryType as BankingCategoryType,
  ImportStatus,
  ImportStep,
  LineReviewStatus,
  MatchStatus as BankingMatchStatus,
  Reconciliation as BankingReconciliation,
  ReconciliationStatus as BankingReconciliationStatus,
  StatementImport,
  StatementLine as BankingStatementLine,
  TransactionCategory,
} from "@/lib/types/banking";
import type {
  Currency,
  FinancialAccount,
  FinancialAccountRow,
} from "@/lib/types/financial-accounts";
import type {
  CategorizationRule,
  FinancialCategory,
} from "@/lib/types/financial-categories";
import type {
  MatchStatus as FinanceMatchStatus,
  Reconciliation as FinanceReconciliation,
  StatementLine as FinanceStatementLine,
} from "@/lib/types/reconciliations";
import type {
  Transaction,
  TransactionReconciliationStatus,
  TransactionRow,
} from "@/lib/types/transactions";
import type { BankingRows } from "./banking-rows";
import { monthStart, ruleFor, usdEquivalent } from "./rules";
import { fetchRemainingPages } from "@/lib/api/paging";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string };

async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof ApiError) {
      return {
        ok: false,
        status: err.status,
        code: err.code,
        message: err.message || "Request failed",
      };
    }
    return {
      ok: false,
      status: 500,
      code: "INTERNAL_ERROR",
      message: err instanceof Error ? err.message : "Unexpected error",
    };
  }
}

async function getAllPages<T>(
  fetchPage: (page: number, size: number) => Promise<unknown>,
  label: string,
  size = 100,
): Promise<T[]> {
  const all: T[] = [];
  const maxPages = 1000;
  for (let page = 0; page < maxPages; page += 1) {
    const response = await fetchPage(page, size);
    const items = extractPageItems<T>(response as never);
    all.push(...items);
    if (Array.isArray(response)) {
      if (items.length < size) return all;
      continue;
    }
    if (!response || typeof response !== "object") throw new Error(`The backend returned an invalid ${label} page.`);
    const metadata = response as { total_pages?: unknown; has_next?: unknown };
    if (typeof metadata.total_pages === "number") {
      if (page + 1 >= metadata.total_pages) return all;
      // The first page tells how many there are: read the rest a few at a time instead of one by one
      if (page === 0 && metadata.total_pages <= maxPages) {
        const rest = await fetchRemainingPages(metadata.total_pages, (next) => fetchPage(next, size));
        for (const response of rest) all.push(...extractPageItems<T>(response as never));
        return all;
      }
      continue;
    }
    if (typeof metadata.has_next === "boolean") {
      if (!metadata.has_next) return all;
      continue;
    }
    if (items.length < size) return all;
  }
  throw new Error(`The backend returned more than ${maxPages * size} ${label} records; refusing to show an incomplete result.`);
}

/* ─── Account Metadata Helpers ────────────────────────────────────────────── */

const accountOpeningDate = (account: AccountResponse) => account.created_at?.slice(0, 10) ?? "";

function mapAccountsToBankingRows(
  rawAccounts: AccountResponse[],
  businessId: string,
): FinancialAccountRow[] {
  // Group CASH_TILL accounts with same branch_id + account_name into a shared till_group_id
  const tillGroups = new Map<string, string>();
  for (const acc of rawAccounts) {
    if (acc.account_type === "CASH_TILL") {
      const key = `${acc.branch_id ?? "biz"}::${acc.account_name.trim().toLowerCase()}`;
      if (!tillGroups.has(key)) {
        tillGroups.set(key, `till-${acc.financial_account_id}`);
      }
    }
  }

  const rows: FinancialAccountRow[] = rawAccounts.map((acc) => {
    const key = `${acc.branch_id ?? "biz"}::${acc.account_name.trim().toLowerCase()}`;
    const tillGroupId = acc.account_type === "CASH_TILL" ? (tillGroups.get(key) ?? `till-${acc.financial_account_id}`) : null;
    return {
      financial_account_id: acc.financial_account_id,
      business_id: businessId,
      account_name: acc.account_name,
      account_type: acc.account_type,
      provider: null,
      account_number_last4: null,
      currency: acc.currency,
      opening_balance: acc.starting_balance,
      opening_balance_date: accountOpeningDate(acc),
      current_balance: acc.current_balance,
      branch_id: acc.is_business_wide ? null : (acc.branch_id ?? null),
      till_group_id: tillGroupId,
      is_active: acc.is_active !== false,
      created_at: acc.created_at ?? "",
      deactivated_at: null,
    };
  });

  return rows;
}

function mapAccountsToFinanceRows(
  rawAccounts: AccountResponse[],
  businessId: string,
): FinancialAccount[] {
  return rawAccounts.map((acc) => ({
    financial_account_id: acc.financial_account_id,
    business_id: businessId,
    account_name: acc.account_name,
    account_type: acc.account_type,
    currency: acc.currency,
    current_balance: acc.current_balance,
    is_business_wide: Boolean(acc.is_business_wide || !acc.branch_id),
    account_number_last4: null,
    is_active: acc.is_active !== false,
    deactivated_at: null,
    branch_id: acc.is_business_wide ? null : (acc.branch_id ?? null),
  }));
}

/* ─── Categories & Rules Mappers ──────────────────────────────────────────── */

function mapCategoriesToBanking(rawCategories: CategoryResponse[]): TransactionCategory[] {
  const valid = rawCategories.filter(
    (c) =>
      c.is_active !== false &&
      (c.category_type === "INCOME" || c.category_type === "EXPENSE" || c.category_type === "TRANSFER"),
  );
  if (valid.length === 0) return [];
  return valid.map((c) => ({
    transaction_category_id: c.business_category_id,
    category_name: c.category_name,
    category_type: c.category_type as BankingCategoryType,
  }));
}

function mapCategoriesToFinance(
  rawCategories: CategoryResponse[],
  businessId: string,
): FinancialCategory[] {
  return rawCategories.map((c, idx) => ({
    category_id: c.business_category_id,
    business_id: businessId,
    category_name: c.category_name,
    category_type:
      c.is_system || c.category_type === "TRANSFER" || c.category_type === "UNCATEGORIZED"
        ? "SYSTEM"
        : (c.category_type as "INCOME" | "EXPENSE"),
    color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] ?? "#2563EB",
    is_active: c.is_active !== false,
    is_system: Boolean(c.is_system || c.category_type === "TRANSFER" || c.category_type === "UNCATEGORIZED"),
  }));
}

function mapRulesToBanking(
  rawRules: RuleResponse[],
  _accounts: FinancialAccountRow[],
  businessId: string,
): CategorisationRule[] {
  return rawRules.map((r) => ({
    rule_id: r.business_category_rule_id,
    business_id: businessId,
    financial_account_id: "*",
    match_text: r.match_text,
    transaction_category_id: r.business_category_id,
    is_active: r.is_active !== false,
    is_learned: false,
    created_by: r.created_by_user_id ?? null,
    created_at: r.created_at ?? "",
  }));
}

function mapRulesToFinance(
  rawRules: RuleResponse[],
  businessId: string,
): CategorizationRule[] {
  return rawRules.map((r) => ({
    rule_id: r.business_category_rule_id,
    business_id: businessId,
    match_type: r.match_type ?? "CONTAINS",
    match_text: r.match_text,
    category_id: r.business_category_id,
    is_active: r.is_active !== false,
    created_by: r.created_by_user_id ?? null,
    created_at: r.created_at ?? "",
  }));
}

/* ─── Transactions Mappers ────────────────────────────────────────────────── */

function mapTransactionsToBanking(
  rawTransactions: TransactionResponse[],
  matchedLineByTxId: Map<string, string>,
  businessId: string,
  defaultRate: number,
): TransactionRow[] {
  return rawTransactions
    .filter((tx) => tx.status !== "REVERSED")
    .map((tx) => {
      const currency: Currency = tx.original_currency;
      const rate = tx.exchange_rate && tx.exchange_rate > 0 ? tx.exchange_rate : defaultRate;
      const absAmount = Math.abs(tx.original_amount);
      const signedAmount = isOutgoing(tx.transaction_type) ? -absAmount : absAmount;
      const computedUsd =
        tx.usd_equivalent !== undefined && tx.usd_equivalent !== null
          ? isOutgoing(tx.transaction_type)
            ? -Math.abs(Number(tx.usd_equivalent))
            : Math.abs(Number(tx.usd_equivalent))
          : usdEquivalent(signedAmount, currency, rate);
      const linkedLineId = matchedLineByTxId.get(tx.transaction_id) ?? null;
      const recStatus: TransactionReconciliationStatus =
        tx.reconciled || linkedLineId || isStatementImport(tx.source)
          ? "MATCHED"
          : "UNMATCHED";
      const catId =
        tx.category_type === "UNCATEGORIZED" ? null : (tx.business_category_id ?? null);

      return {
        transaction_id: tx.transaction_id,
        business_id: businessId,
        financial_account_id: tx.financial_account_id,
        branch_id: tx.branch_id ?? null,
        transaction_date: tx.transaction_date.slice(0, 10),
        description: tx.description ?? "",
        reference_number: tx.reference_number ?? null,
        amount: signedAmount,
        currency,
        exchange_rate: rate,
        usd_equivalent: computedUsd,
        transaction_category_id: catId,
        statement_line_id: linkedLineId,
        reconciliation_status: recStatus,
        created_at: tx.created_at ?? "",
      };
    });
}

function mapTransactionsToFinance(
  rawTransactions: TransactionResponse[],
  businessId: string,
  uncategorizedCategoryId: string,
  defaultRate: number,
): Transaction[] {
  return rawTransactions
    .filter((tx) => tx.status !== "REVERSED")
    .map((tx) => {
      const currency: Currency = tx.original_currency;
      const rate = tx.exchange_rate && tx.exchange_rate > 0 ? tx.exchange_rate : defaultRate;
      const absAmount = Math.abs(tx.original_amount);
      const usdAmount =
        tx.usd_equivalent !== undefined && tx.usd_equivalent !== null
          ? Math.abs(Number(tx.usd_equivalent))
          : Math.abs(usdEquivalent(absAmount, currency, rate));
      const txType: Transaction["transaction_type"] =
        tx.transfer_group_id || tx.category_type === "TRANSFER"
          ? "TRANSFER"
          : isOutgoing(tx.transaction_type)
            ? "EXPENSE"
            : "INCOME";
      // finance-service sources, plus the early draft's names in case an older service still sends them
      const sourceMap: Record<string, Transaction["source"]> = {
        MANUAL_ENTRY: "MANUAL",
        BANK_IMPORT: "BANK_IMPORT",
        FILE_IMPORT: "BANK_IMPORT",
        AI_RECEIPT: "AI_RECEIPT",
        SALE: "SALE",
        PAYMENT: "PAYMENT",
        WEBHOOK: "MANUAL",
        MANUAL: "MANUAL",
        AI_EXTRACTED: "AI_RECEIPT",
        INTEGRATION: "MANUAL",
        STATEMENT_IMPORT: "BANK_IMPORT",
      };
      return {
        transaction_id: tx.transaction_id,
        business_id: businessId,
        branch_id: tx.branch_id ?? null,
        reference_number: tx.reference_number ?? null,
        transaction_date: tx.transaction_date.slice(0, 10),
        description: tx.description ?? "",
        transaction_type: txType,
        direction: isOutgoing(tx.transaction_type) ? "OUT" : "IN",
        financial_account_id: tx.financial_account_id,
        category_id: tx.business_category_id ?? uncategorizedCategoryId,
        original_amount: absAmount,
        original_currency: currency,
        exchange_rate: rate,
        usd_equivalent: usdAmount,
        source: sourceMap[tx.source] ?? "MANUAL",
        reconciliation_status: tx.reconciled ? "MATCHED" : "UNRECONCILED",
        rule_id: null,
        reverses_transaction_id: null,
        created_at: tx.created_at ?? "",
      };
    });
}

/* ─── Statement Imports, Lines & Reconciliations Mappers ─────────────────── */

function mapBackendReconStatus(status?: string | null): BankingReconciliationStatus {
  if (status === "SUBMITTED") return "SUBMITTED";
  if (status === "RETURNED") return "RETURNED";
  if (status === "SIGNED_OFF") return "SIGNED_OFF";
  return "DRAFT";
}

function mapImportsAndLinesToBanking(
  rawImports: StatementImportRow[],
  linesByImport: Map<string, LineResponse[]>,
  reconciliationsById: Map<string, ReconciliationRow | ReconciliationDetail>,
  accountsById: Map<string, FinancialAccountRow>,
  txById: Map<string, TransactionResponse>,
  rules: CategorisationRule[],
): {
  imports: StatementImport[];
  lines: BankingStatementLine[];
  reconciliations: BankingReconciliation[];
} {
  const imports: StatementImport[] = [];
  const lines: BankingStatementLine[] = [];
  const reconciliations: BankingReconciliation[] = [];
  const seenReconIds = new Set<string>();

  for (const imp of rawImports) {
    const rawLines = linesByImport.get(imp.import_job_id) ?? [];
    const account = accountsById.get(imp.financial_account_id);
    if (!account) throw new Error(`Statement import ${imp.import_job_id} references an account missing from the accounts API response.`);
    const recon = imp.reconciliation_id ? reconciliationsById.get(imp.reconciliation_id) : undefined;
    const periodDate = imp.period_start ?? recon?.period_start ?? rawLines[0]?.transaction_date;
    if (!periodDate || !/^\d{4}-\d{2}-\d{2}/.test(periodDate)) {
      throw new Error(`Statement import ${imp.import_job_id} has no valid reporting period in the API response.`);
    }
    const periodMonth = monthStart(periodDate.slice(0, 10));

    const mappedLines: BankingStatementLine[] = rawLines.map((ln) => {
      if (!ln.bank_transaction_id || !ln.transaction_date || !Number.isFinite(ln.amount) || typeof ln.description !== "string") {
        throw new Error(`Statement import ${imp.import_job_id} contains a line with missing identity, date, description, or amount.`);
      }
      const matchedTx = ln.matched_transaction_id ? txById.get(ln.matched_transaction_id) : undefined;
      const suggestedTx = ln.suggested_transaction_id ? txById.get(ln.suggested_transaction_id) : undefined;
      const matchedRule = ruleFor(ln.description, rules);

      // The category chosen on a line that has no record yet: it will get one when the statement is completed
      const pendingCategoryId = ln.reconciliation_status === "UNMATCHED" && ln.business_category_id ? ln.business_category_id : null;
      const acceptedCategoryId =
        matchedTx?.business_category_id && matchedTx.category_type !== "UNCATEGORIZED"
          ? matchedTx.business_category_id
          : pendingCategoryId;
      const suggestedCategoryId =
        acceptedCategoryId ??
        (suggestedTx?.business_category_id && suggestedTx.category_type !== "UNCATEGORIZED"
          ? suggestedTx.business_category_id
          : matchedRule?.transaction_category_id ?? null);

      let matchStatus: BankingMatchStatus = "UNMATCHED";
      let matchedRecordId: string | null = null;

      if (ln.reconciliation_status === "MATCHED" && ln.matched_transaction_id) {
        if (isStatementImport(matchedTx?.source)) {
          matchStatus = "NEW";
          matchedRecordId = null;
        } else {
          matchStatus = "MATCHED";
          matchedRecordId = ln.matched_transaction_id;
        }
      } else if (ln.suggestion_status === "PENDING" && ln.suggested_transaction_id) {
        matchStatus = "SUGGESTED";
        matchedRecordId = ln.suggested_transaction_id;
      } else if (pendingCategoryId) {
        matchStatus = "NEW";
      } else if (ln.matched_transaction_id) {
        matchStatus = "MATCHED";
        matchedRecordId = ln.matched_transaction_id;
      }

      const reviewStatus: LineReviewStatus =
        acceptedCategoryId !== null
          ? matchStatus === "SUGGESTED"
            ? "TO_CONFIRM"
            : "FIXED"
          : suggestedCategoryId !== null
            ? "TO_CONFIRM"
            : "NEEDS_CATEGORY";

      return {
        statement_line_id: ln.bank_transaction_id,
        statement_import_id: imp.import_job_id,
        line_date: ln.transaction_date.slice(0, 10),
        description: ln.description,
        reference_number: ln.reference_number ?? null,
        amount: ln.amount,
        suggested_category_id: suggestedCategoryId,
        suggestion_confidence: null,
        transaction_category_id: acceptedCategoryId,
        category_source: acceptedCategoryId
          ? matchedTx?.category_source === "RULE_BASED"
            ? "RULE"
            : matchedTx?.category_source === "AI_SUGGESTED"
              ? "AI"
              : "USER"
          : matchedRule
            ? "RULE"
            : null,
        applied_rule_id: matchedRule?.rule_id ?? null,
        review_status: reviewStatus,
        is_duplicate: Boolean(ln.is_duplicate),
        duplicate_of_line_id: null,
        match_status: matchStatus,
        matched_record_type: matchedRecordId ? "TRANSACTION" : null,
        matched_record_id: matchedRecordId,
        unlinked_record_id: null,
        categorised_by: null,
        categorised_at: null,
      };
    });

    lines.push(...mappedLines);

    const reconStatus = mapBackendReconStatus(recon?.status ?? imp.reconciliation_state);
    const importStatus: ImportStatus =
      reconStatus === "SIGNED_OFF" ? "COMPLETED" : "NEEDS_REVIEW";
    const hasUncategorised = mappedLines.some(
      (l) => !l.is_duplicate && l.transaction_category_id === null,
    );
    const currentStep: ImportStep =
      reconStatus === "SUBMITTED" || reconStatus === "SIGNED_OFF" || reconStatus === "RETURNED" || !hasUncategorised
        ? "RECONCILE"
        : "CATEGORISE";

    const openingBal = recon?.statement_opening_balance ?? null;
    const closingBal = recon?.statement_closing_balance ?? null;
    const reconId = recon?.reconciliation_id ?? imp.reconciliation_id ?? null;
    if (reconId && !seenReconIds.has(reconId)) {
      seenReconIds.add(reconId);
      reconciliations.push({
        reconciliation_id: reconId,
        financial_account_id: imp.financial_account_id,
        period_month: periodMonth,
        status: reconStatus,
        statement_opening_balance: recon?.statement_opening_balance ?? null,
        statement_closing_balance: closingBal,
        book_closing_balance: recon?.system_closing_balance ?? null,
        submitted_by: recon?.prepared_by_user_id ?? recon?.reconciled_by_user_id ?? null,
        submitted_at: recon?.submitted_at ?? null,
        signed_off_by: recon?.signed_off_by_user_id ?? null,
        signed_off_at: recon?.signed_off_at ?? null,
        returned_by: null,
        returned_at: reconStatus === "RETURNED" ? (recon?.created_at ?? null) : null,
        return_reason: recon?.review_note ?? null,
        reopened_by: null,
        reopened_at: null,
      });
    }

    imports.push({
      statement_import_id: imp.import_job_id,
      financial_account_id: imp.financial_account_id,
      reconciliation_id: reconId,
      file_name: "Statement import",
      file_size: null,
      file_storage_key: null,
      currency: account.currency,
      period_month: periodMonth,
      statement_opening_balance: openingBal,
      statement_closing_balance: closingBal,
      line_count: imp.records_total ?? mappedLines.length,
      duplicate_count: imp.duplicate_count ?? mappedLines.filter((l) => l.is_duplicate).length,
      before_as_of_count: 0,
      current_step: currentStep,
      import_status: importStatus,
      failure_reason: null,
      imported_by: null,
      imported_at: imp.received_at ?? null,
    });
  }

  // Include any standalone reconciliations not already linked to an import row
  for (const recon of reconciliationsById.values()) {
    if (!seenReconIds.has(recon.reconciliation_id)) {
      seenReconIds.add(recon.reconciliation_id);
      if (!recon.period_start || !/^\d{4}-\d{2}-\d{2}/.test(recon.period_start)) {
        throw new Error(`Reconciliation ${recon.reconciliation_id} has no valid period in the API response.`);
      }
      if (recon.statement_closing_balance == null || recon.system_closing_balance == null) {
        throw new Error(`Reconciliation ${recon.reconciliation_id} has no closing balances in the API response.`);
      }
      const periodMonth = monthStart(recon.period_start.slice(0, 10));
      reconciliations.push({
        reconciliation_id: recon.reconciliation_id,
        financial_account_id: recon.financial_account_id,
        period_month: periodMonth,
        status: mapBackendReconStatus(recon.status),
        statement_opening_balance: recon.statement_opening_balance ?? null,
        statement_closing_balance: Number(recon.statement_closing_balance),
        book_closing_balance: Number(recon.system_closing_balance),
        submitted_by: recon.prepared_by_user_id ?? recon.reconciled_by_user_id ?? null,
        submitted_at: recon.submitted_at ?? null,
        signed_off_by: recon.signed_off_by_user_id ?? null,
        signed_off_at: recon.signed_off_at ?? null,
        returned_by: null,
        returned_at: recon.status === "RETURNED" ? (recon.created_at ?? null) : null,
        return_reason: recon.review_note ?? null,
        reopened_by: null,
        reopened_at: null,
      });
    }
  }

  return { imports, lines, reconciliations };
}

/* ─── Load All Banking & Financial Records Data from finance-service ─────── */

export type LoadedBankingBundle = {
  bankingRows: Omit<BankingRows, "rule_saved_line_ids">;
  summary: AccountSummary | null;
  financeData: {
    accounts: FinancialAccount[];
    categories: FinancialCategory[];
    rules: CategorizationRule[];
    transactions: Transaction[];
    reconciliations: FinanceReconciliation[];
    statementLines: FinanceStatementLine[];
  };
};

export async function loadBankingDataAction(params: {
  businessId: string;
  exchangeRate: number;
}): Promise<ActionResult<LoadedBankingBundle>> {
  return runAction(async () => {
    if (!params.businessId || !Number.isFinite(params.exchangeRate) || params.exchangeRate <= 0) {
      throw new Error("Authenticated business details are required to load banking data.");
    }
    const { businessId, exchangeRate } = params;

    const [
      rawAccounts,
      summary,
      rawCategories,
      rawRules,
      importRows,
      txRows,
      reconRows,
    ] = await Promise.all([
      listBankAccounts(),
      getBankAccountsSummary(),
      listFinancialCategories(),
      listCategoryRules(),
      getAllPages<StatementImportRow>((page, size) => listStatementImports({ page, size }), "statement imports", 100),
      getAllPages<TransactionResponse>((page, size) => listBankTransactions({ page, size }), "bank transactions"),
      getAllPages<ReconciliationRow>((page, size) => listReconciliations({ page, size }), "reconciliations", 100),
    ]);

    if (!Array.isArray(rawAccounts) || !Array.isArray(rawCategories) || !Array.isArray(rawRules)) {
      throw new Error("The banking API returned an invalid accounts, categories, or rules list.");
    }
    const accountsList = rawAccounts;
    const categoriesList = rawCategories;
    const rulesList = rawRules;

    // Fetch statement lines for each import job in parallel
    const linesByImport = new Map<string, LineResponse[]>();
    await Promise.all(
      importRows.map(async (imp) => {
        const lines = await getAllPages<LineResponse>((page, size) => listStatementLines(imp.import_job_id, { page, size }), `statement lines for import ${imp.import_job_id}`);
        linesByImport.set(imp.import_job_id, lines);
      }),
    );

    const reconciliationsById = new Map<string, ReconciliationRow | ReconciliationDetail>();
    for (const r of reconRows) {
      reconciliationsById.set(r.reconciliation_id, r);
    }

    const bankingAccounts = mapAccountsToBankingRows(accountsList, businessId);
    const accountsById = new Map(bankingAccounts.map((a) => [a.financial_account_id, a]));
    const bankingCategories = mapCategoriesToBanking(categoriesList);
    const bankingRules = mapRulesToBanking(rulesList, bankingAccounts, businessId);

    const txById = new Map(txRows.map((t) => [t.transaction_id, t]));
    const matchedLineByTxId = new Map<string, string>();
    for (const lineList of linesByImport.values()) {
      for (const ln of lineList) {
        if (ln.matched_transaction_id) {
          matchedLineByTxId.set(ln.matched_transaction_id, ln.bank_transaction_id);
        }
      }
    }

    const mapped = mapImportsAndLinesToBanking(
      importRows,
      linesByImport,
      reconciliationsById,
      accountsById,
      txById,
      bankingRules,
    );
    const { imports, reconciliations } = mapped;
    // Lines of imports still in review get a category suggestion from ai-service (rules, earlier
    // descriptions, then the LLM); the importer confirms or changes each one
    const lines = await withAiCategorySuggestions({
      lines: mapped.lines,
      reviewing: new Set(imports.filter((imp) => imp.import_status === "NEEDS_REVIEW").map((imp) => imp.statement_import_id)),
      categories: categoriesList,
      rules: rulesList,
      history: txRows
        .filter((tx) => tx.business_category_id && tx.category_type !== "UNCATEGORIZED" && tx.description?.trim())
        .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))
        .map((tx) => ({ description: tx.description, business_category_id: tx.business_category_id! })),
    });

    const bankingTransactions = mapTransactionsToBanking(
      txRows,
      matchedLineByTxId,
      businessId,
      exchangeRate,
    );

    // Map FinanceRows equivalents for /financial-records/*
    const financeAccounts = mapAccountsToFinanceRows(accountsList, businessId);
    const financeCategories = mapCategoriesToFinance(categoriesList, businessId);
    const uncategorizedCat =
      financeCategories.find((c) => c.category_name.toLowerCase().includes("uncategor"))?.category_id ??
      financeCategories[0]?.category_id;
    if (txRows.some((tx) => !tx.business_category_id) && !uncategorizedCat) {
      throw new Error("The backend did not return an uncategorized financial category.");
    }
    const financeRules = mapRulesToFinance(rulesList, businessId);
    const financeTransactions = mapTransactionsToFinance(
      txRows,
      businessId,
      uncategorizedCat,
      exchangeRate,
    );

    const importIdByReconId = new Map(imports.flatMap((i) => i.reconciliation_id ? [[i.reconciliation_id, i.statement_import_id] as const] : []));
    const financeReconciliations: FinanceReconciliation[] = reconciliations.map((r) => ({
      reconciliation_id: r.reconciliation_id,
      financial_account_id: r.financial_account_id,
      period_month: r.period_month,
      statement_balance: r.statement_closing_balance,
      statement_opening: r.statement_opening_balance ?? null,
      statement_import_id: importIdByReconId.get(r.reconciliation_id) ?? null,
      status: r.status,
      prepared_by: r.submitted_by,
      submitted_at: r.submitted_at,
      signed_off_by: r.signed_off_by,
      signed_off_at: r.signed_off_at,
      return_note: r.return_reason,
      reopen_reason: null,
      is_month_reconciled: r.status === "SIGNED_OFF",
      document_id: null,
    }));

    const reconIdByImportId = new Map(imports.flatMap((i) => i.reconciliation_id ? [[i.statement_import_id, i.reconciliation_id] as const] : []));
    const financeStatementLines: FinanceStatementLine[] = [];
    for (const [impId, rawLineList] of linesByImport.entries()) {
      const reconId = reconIdByImportId.get(impId);
      if (!reconId) continue;
      for (const ln of rawLineList) {
        let matchStatus: FinanceMatchStatus = "UNMATCHED";
        if (ln.is_excluded) matchStatus = "EXCLUDED";
        else if (ln.is_exception) matchStatus = "DISCREPANCY";
        else if (ln.reconciliation_status === "MATCHED") matchStatus = "MATCHED";
        else if (ln.suggestion_status === "PENDING" && ln.suggested_transaction_id) matchStatus = "SUGGESTED";
        else if (ln.reconciliation_status === "DISCREPANCY") matchStatus = "DISCREPANCY";

        financeStatementLines.push({
          statement_line_id: ln.bank_transaction_id,
          reconciliation_id: reconId,
          line_date: ln.transaction_date.slice(0, 10),
          description: ln.description ?? "",
          reference_number: ln.reference_number ?? null,
          amount: Number(ln.amount),
          match_status: matchStatus,
          transaction_id: ln.matched_transaction_id ?? null,
          // Only a live suggestion counts. One the person rejected stays on the line in finance, but showing it as the line's
          // record left the line with a single action (categorise and match that same record) and no way to match it by hand
          suggested_transaction_id: ln.suggestion_status === "PENDING" ? (ln.suggested_transaction_id ?? null) : null,
          created_transaction: Boolean(
            ln.matched_transaction_id &&
              isStatementImport(txById.get(ln.matched_transaction_id)?.source),
          ),
          suggestion_confidence: null,
          flag_note: ln.exception_note ?? null,
          accept_note: null,
          exclude_reason: ln.is_excluded ? "Excluded line" : null,
          imported_at: imports.find((item) => item.statement_import_id === impId)?.imported_at ?? null,
          category_id: ln.matched_transaction_id
            ? (txById.get(ln.matched_transaction_id)?.business_category_id ?? null)
            : null,
          resolved_by: null,
          flagged_by: null,
          flagged_at: null,
        });
      }
    }

    return {
      bankingRows: {
        accounts: bankingAccounts,
        transactions: bankingTransactions,
        categories: bankingCategories,
        rules: bankingRules,
        imports,
        lines,
        reconciliations,
      },
      summary,
      financeData: {
        accounts: financeAccounts,
        categories: financeCategories,
        rules: financeRules,
        transactions: financeTransactions,
        reconciliations: financeReconciliations,
        statementLines: financeStatementLines,
      },
    };
  });
}

/* ─── 1. Financial Account Actions ────────────────────────────────────────── */

export async function createBankAccountAction(input: {
  account_name: string;
  account_type: "CASH_TILL" | "BANK_ACCOUNT" | "MOBILE_WALLET";
  currency: "USD" | "KHR";
  opening_balance?: number;
  opening_balance_usd?: number;
  opening_balance_khr?: number;
  branch_id?: string | null;
}): Promise<ActionResult<AccountResponse[]>> {
  return runAction(async () => {
    const isBusinessWide = !input.branch_id;
    if (input.account_type === "CASH_TILL") {
      const usdAcc = await createBankAccount({
        account_name: input.account_name.trim(),
        account_type: "CASH_TILL",
        currency: "USD",
        starting_balance: input.opening_balance_usd ?? 0,
        is_business_wide: isBusinessWide,
        branch_id: input.branch_id ?? null,
      });
      const khrAcc = await createBankAccount({
        account_name: input.account_name.trim(),
        account_type: "CASH_TILL",
        currency: "KHR",
        starting_balance: input.opening_balance_khr ?? 0,
        is_business_wide: isBusinessWide,
        branch_id: input.branch_id ?? null,
      });
      return [usdAcc, khrAcc];
    }
    const created = await createBankAccount({
      account_name: input.account_name.trim(),
      account_type: input.account_type,
      currency: input.currency,
      starting_balance: input.opening_balance ?? 0,
      is_business_wide: isBusinessWide,
      branch_id: input.branch_id ?? null,
    });
    return [created];
  });
}

export async function updateBankAccountAction(
  accountIds: string[],
  input: {
    account_name: string;
    account_type: "CASH_TILL" | "BANK_ACCOUNT" | "MOBILE_WALLET";
    currency: "USD" | "KHR";
    branch_id: string | null;
  },
): Promise<ActionResult<AccountResponse[]>> {
  return runAction(async () => {
    const realIds = accountIds.filter((id) => !id.endsWith("-usd") && !id.endsWith("-khr"));
    const updated: AccountResponse[] = [];
    for (const id of realIds) {
      const res = await updateBankAccount(id, {
        account_name: input.account_name.trim(),
        account_type: input.account_type,
        currency: input.currency,
        is_business_wide: !input.branch_id,
        branch_id: input.branch_id ?? null,
      });
      updated.push(res);
    }
    return updated;
  });
}

export async function deactivateBankAccountAction(
  accountIds: string[],
): Promise<ActionResult<AccountResponse[]>> {
  return runAction(async () => {
    const realIds = accountIds.filter((id) => !id.endsWith("-usd") && !id.endsWith("-khr"));
    return Promise.all(realIds.map((id) => deactivateBankAccount(id)));
  });
}

export async function activateBankAccountAction(
  accountIds: string[],
): Promise<ActionResult<AccountResponse[]>> {
  return runAction(async () => {
    const realIds = accountIds.filter((id) => !id.endsWith("-usd") && !id.endsWith("-khr"));
    return Promise.all(realIds.map((id) => activateBankAccount(id)));
  });
}

/* ─── 2. Transaction & Transfer Actions ───────────────────────────────────── */

export async function categorizeTransactionsAction(
  transactionIds: string[],
  businessCategoryId: string,
): Promise<ActionResult<number>> {
  return runAction(() =>
    categorizeTransactions({
      transaction_ids: transactionIds,
      business_category_id: businessCategoryId,
    }),
  );
}

/** One transaction by id, e.g. the expense a possible-duplicate receipt matches */
export async function getBankTransactionAction(transactionId: string): Promise<ActionResult<TransactionResponse>> {
  return runAction(() => getBankTransaction(transactionId));
}

export async function deleteDraftTransactionAction(
  transactionId: string,
): Promise<ActionResult<void>> {
  return runAction(() => deleteDraftTransaction(transactionId));
}

export async function postDraftTransactionAction(
  transactionId: string,
): Promise<ActionResult<TransactionResponse>> {
  return runAction(() => postDraftTransaction(transactionId));
}

export async function reverseTransactionAction(
  transactionId: string,
  reason: string,
): Promise<ActionResult<TransactionResponse>> {
  return runAction(() => reverseTransaction(transactionId, { reason }));
}

/* ─── 3. Category Rules Actions ───────────────────────────────────────────── */

export async function createCategoryRuleAction(body: {
  match_type?: BackendRuleMatchType;
  match_text: string;
  business_category_id: string;
  apply_to_existing?: boolean;
}): Promise<ActionResult<RuleResponse>> {
  return runAction(() =>
    createCategoryRule({
      match_type: body.match_type ?? "CONTAINS",
      match_text: body.match_text.trim(),
      business_category_id: body.business_category_id,
      apply_to_existing: body.apply_to_existing ?? true,
    }),
  );
}

export async function updateCategoryRuleAction(
  ruleId: string,
  body: {
    match_type: BackendRuleMatchType;
    match_text: string;
    business_category_id: string;
    apply_to_existing?: boolean;
  },
): Promise<ActionResult<RuleResponse>> {
  return runAction(() => updateCategoryRule(ruleId, body));
}

export async function deleteCategoryRuleAction(ruleId: string): Promise<ActionResult<void>> {
  return runAction(() => deleteCategoryRule(ruleId));
}

export async function toggleCategoryRuleAction(
  ruleId: string,
  isActive: boolean,
): Promise<ActionResult<RuleResponse>> {
  return runAction(() =>
    isActive ? activateCategoryRule(ruleId) : deactivateCategoryRule(ruleId),
  );
}

/* ─── 4. Statement Import & Line Actions ──────────────────────────────────── */

export async function postSingleStatementLineAction(
  lineId: string,
  body: {
    create_new: boolean;
    branch_id?: string | null;
    business_category_id?: string | null;
  },
): Promise<ActionResult<LineResponse>> {
  return runAction(() => postSingleStatementLine(lineId, body));
}

export async function matchStatementLineAction(
  lineId: string,
  transactionId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => matchStatementLine(lineId, { transaction_id: transactionId }));
}

export async function unmatchStatementLineAction(
  lineId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => unmatchStatementLine(lineId));
}

/** Keeps the category of a line that has no record yet (null clears it); the record is created when the statement is completed */
export async function setStatementLineCategoryAction(
  lineId: string,
  categoryId: string | null,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => setStatementLineCategory(lineId, { business_category_id: categoryId }));
}

export async function rejectStatementLineSuggestionAction(
  lineId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => rejectStatementLineSuggestion(lineId));
}

export async function linkStatementLineToBillAction(
  lineId: string,
  billId: string,
  paymentMethod: BackendPaymentMethod = "BANK",
): Promise<ActionResult<LineResponse>> {
  return runAction(() =>
    linkStatementLineToBill(lineId, { bill_id: billId, payment_method: paymentMethod }),
  );
}

export async function excludeStatementLineAction(
  lineId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => excludeStatementLine(lineId));
}

export async function restoreExcludedStatementLineAction(
  lineId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => restoreExcludedStatementLine(lineId));
}

export async function flagStatementLineExceptionAction(
  lineId: string,
  body: ExceptionRequest,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => flagStatementLineException(lineId, body));
}

export async function clearStatementLineExceptionAction(
  lineId: string,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => clearStatementLineException(lineId));
}

export async function adjustStatementLineDiscrepancyAction(
  lineId: string,
  body: AdjustRequest,
): Promise<ActionResult<LineResponse>> {
  return runAction(() => adjustStatementLineDiscrepancy(lineId, body));
}

/* ─── 5. Reconciliation Actions ───────────────────────────────────────────── */

export async function getReconciliationDetailAction(
  reconciliationId: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => getReconciliationDetail(reconciliationId));
}

/** Starts the reconciliation of a statement that was just imported: its balances come from the import. */
export async function startReconciliationAction(
  importJobId: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => startReconciliation({ import_job_id: importJobId }));
}

export async function updateReconciliationBalancesAction(
  reconciliationId: string,
  body: { statement_opening_balance: number; statement_closing_balance: number },
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => updateReconciliationBalances(reconciliationId, body));
}

export async function submitReconciliationAction(
  reconciliationId: string,
  importJobId?: string | null,
  /** A business-wide account has no branch of its own, and finance needs one for the records it creates now */
  branchId?: string | null,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(async () => {
    if (importJobId) {
      // The lines that matched nothing become records now, each with the category chosen on it
      await postStatementImportLines(importJobId, { branch_id: branchId ?? null });
    }
    return submitReconciliation(reconciliationId);
  });
}

export async function signOffReconciliationAction(
  reconciliationId: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => signOffReconciliation(reconciliationId));
}

export async function reopenReconciliationAction(
  reconciliationId: string,
  reopenReason: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => reopenReconciliation(reconciliationId, { reopen_reason: reopenReason }));
}

export async function fixReconciliationAction(
  reconciliationId: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() => fixReconciliation(reconciliationId));
}

export async function returnReconciliationAction(
  reconciliationId: string,
  reviewNote: string,
): Promise<ActionResult<ReconciliationDetail>> {
  return runAction(() =>
    returnReconciliation(reconciliationId, { review_note: reviewNote }),
  );
}

/* ─── 6. Categories Actions (/financial-records/categories) ───────────────── */

export async function createFinancialCategoryAction(body: {
  category_name: string;
  category_type: "INCOME" | "EXPENSE" | "TRANSFER";
  description?: string | null;
}): Promise<ActionResult<CategoryResponse>> {
  return runAction(() => createFinancialCategory(body));
}

export async function updateFinancialCategoryAction(
  categoryId: string,
  body: {
    category_name: string;
    category_type: "INCOME" | "EXPENSE" | "TRANSFER";
    description?: string | null;
  },
): Promise<ActionResult<CategoryResponse>> {
  return runAction(() => updateFinancialCategory(categoryId, body));
}

export async function deleteFinancialCategoryAction(
  categoryId: string,
): Promise<ActionResult<void>> {
  return runAction(() => deleteFinancialCategory(categoryId));
}

export async function toggleFinancialCategoryAction(
  categoryId: string,
  isActive: boolean,
): Promise<ActionResult<CategoryResponse>> {
  return runAction(() =>
    isActive ? activateFinancialCategory(categoryId) : deactivateFinancialCategory(categoryId),
  );
}

/* ─── 7. AI Service Actions (/api/v1/ai/*) ────────────────────────────────── */

export async function suggestCategoriesAction(
  body: CategorySuggestRequest,
): Promise<ActionResult<CategorySuggestResponse>> {
  return runAction(() => suggestCategories(body));
}

export async function captureBankStatementAction(
  formData: FormData,
): Promise<ActionResult<StatementCaptureDraft>> {
  return runAction(async () => {
    const file = formData.get("file");
    if (!(file instanceof Blob)) {
      throw new Error("Missing statement file");
    }
    return captureBankStatement(file);
  });
}

export async function cleanupCapturedStatementAction(
  body: CleanupRequest,
): Promise<ActionResult<CleanupResponse>> {
  return runAction(() => cleanupCapturedStatement(body));
}

export async function validateStatementRowsAction(
  body: ValidateRequest,
): Promise<ActionResult<ValidateResponse>> {
  return runAction(() => validateStatementRows(body));
}

/** Saves the reviewed rows as a new statement (ai-service → finance-service); answers the new import's id */
export async function submitStatementAction(body: {
  financial_account_id: string;
  lines: SubmitStatementLine[];
}): Promise<ActionResult<SubmitStatementResponse>> {
  return runAction(() => submitStatement(body));
}

export async function attachStatementFileAction(importJobId: string, formData: FormData): Promise<ActionResult<{ file_name: string }>> {
  return runAction(() => attachStatementFile(importJobId, formData));
}

export async function getStatementFileAction(importJobId: string): Promise<ActionResult<{ file_name: string; url: string }>> {
  return runAction(() => getStatementFile(importJobId));
}

export async function getAiJobAction(
  jobId: string,
): Promise<ActionResult<AiJobStatusResponse>> {
  return runAction(() => getAiJob(jobId));
}

export async function cancelAiJobAction(
  jobId: string,
): Promise<ActionResult<void>> {
  return runAction(() => cancelAiJob(jobId));
}
