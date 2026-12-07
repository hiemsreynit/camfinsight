import "server-only";

import { conflict, notFound } from "../../core/http";
import type { DemoDb } from "../../core/store";
import { isoNow, newId } from "../../core/util";
import { type DemoFinancialCategory, EXCHANGE_RATE, FIN_CATEGORY } from "../../seed/core";
import {
  type BankAccount,
  type BankTransaction,
  type BankingState,
  type CategoryRule,
  type Reconciliation,
  type StatementImport,
  type StatementLine,
  type TxSource,
  type TxType,
  bookBalance,
  categoryKind,
  findCategory,
  roundFor,
  toUsd,
} from "./state";

/** The response shapes of finance-service, built from the sandbox records. */

export const accountView = (state: BankingState, a: BankAccount) => ({
  financial_account_id: a.financial_account_id,
  account_name: a.account_name,
  account_type: a.account_type,
  currency: a.currency,
  starting_balance: a.starting_balance,
  current_balance: bookBalance(state, a),
  is_business_wide: a.is_business_wide,
  is_active: a.is_active,
  branch_id: a.branch_id,
  created_at: a.created_at,
});

export function findAccount(state: BankingState, id: string): BankAccount {
  const account = state.accounts.find((a) => a.financial_account_id === id);
  if (!account) throw notFound("Account");
  return account;
}

/** Transactions held as MATCHED by some statement line */
export const reconciledIds = (state: BankingState) =>
  new Set(state.lines.filter((l) => l.reconciliation_status === "MATCHED" && l.matched_transaction_id).map((l) => l.matched_transaction_id!));

export function txView(db: DemoDb, state: BankingState, tx: BankTransaction, reconciled?: Set<string>) {
  const account = state.accounts.find((a) => a.financial_account_id === tx.financial_account_id);
  const category = findCategory(db, tx.business_category_id);
  return {
    transaction_id: tx.transaction_id,
    transaction_type: tx.transaction_type,
    original_amount: tx.original_amount,
    original_currency: tx.original_currency,
    exchange_rate: tx.exchange_rate,
    usd_equivalent: tx.usd_equivalent,
    transaction_date: tx.transaction_date,
    description: tx.description,
    counterparty_name: tx.counterparty_name,
    reference_number: tx.reference_number,
    status: tx.status,
    source: tx.source,
    category_source: tx.category_source,
    attachment_url: tx.attachment_url,
    reversal_reason: tx.reversal_reason,
    reversed_at: tx.reversed_at,
    transfer_group_id: tx.transfer_group_id,
    financial_account_id: tx.financial_account_id,
    account_name: account?.account_name ?? "",
    branch_id: tx.branch_id,
    business_category_id: tx.business_category_id,
    category_name: category?.category_name ?? null,
    category_type: category ? categoryKind(category) : null,
    created_by_user_id: tx.created_by_user_id,
    reversed_by_user_id: tx.reversed_by_user_id,
    reconciled: (reconciled ?? reconciledIds(state)).has(tx.transaction_id),
    created_at: tx.created_at,
  };
}

export function findTx(state: BankingState, id: string): BankTransaction {
  const tx = state.transactions.find((t) => t.transaction_id === id);
  if (!tx) throw notFound("Transaction");
  return tx;
}

export type NewTransaction = {
  financial_account_id: string;
  transaction_type: TxType;
  /** Positive, in the account's currency */
  amount: number;
  transaction_date: string;
  description: string;
  business_category_id?: string | null;
  branch_id?: string | null;
  counterparty_name?: string | null;
  reference_number?: string | null;
  source?: TxSource;
  status?: "DRAFT" | "POSTED";
  created_by_user_id?: string | null;
  attachment_url?: string | null;
  created_from_line_id?: string | null;
};

/** Adds a transaction to an account (also for other domains: a sale paid by KHQR, a bill payment...) */
export function recordTransaction(state: BankingState, input: NewTransaction): BankTransaction {
  const account = findAccount(state, input.financial_account_id);
  const amount = roundFor(account.currency, Math.abs(input.amount));
  const tx: BankTransaction = {
    transaction_id: newId(),
    transaction_type: input.transaction_type,
    original_amount: amount,
    original_currency: account.currency,
    exchange_rate: EXCHANGE_RATE,
    usd_equivalent: toUsd(amount, account.currency),
    transaction_date: input.transaction_date.slice(0, 10),
    description: input.description,
    counterparty_name: input.counterparty_name ?? null,
    reference_number: input.reference_number ?? null,
    status: input.status ?? "POSTED",
    source: input.source ?? "MANUAL_ENTRY",
    category_source: input.business_category_id && input.business_category_id !== FIN_CATEGORY.uncategorised ? "MANUAL" : null,
    attachment_url: input.attachment_url ?? null,
    reversal_reason: null,
    reversed_at: null,
    transfer_group_id: null,
    financial_account_id: account.financial_account_id,
    branch_id: input.branch_id ?? account.branch_id,
    business_category_id: input.business_category_id || FIN_CATEGORY.uncategorised,
    created_by_user_id: input.created_by_user_id ?? null,
    reversed_by_user_id: null,
    created_at: isoNow(),
    created_from_line_id: input.created_from_line_id ?? null,
  };
  state.transactions.push(tx);
  return tx;
}

// ---- Statements ----

export const lineView = (l: StatementLine, branchId: string | null) => ({
  bank_transaction_id: l.bank_transaction_id,
  transaction_date: l.transaction_date,
  description: l.description,
  amount: l.amount,
  reference_number: l.reference_number,
  balance: l.balance,
  currency: l.currency,
  reconciliation_status: l.reconciliation_status,
  suggestion_status: l.suggestion_status,
  is_exception: l.is_exception,
  exception_note: l.exception_note,
  is_duplicate: l.is_duplicate,
  is_excluded: l.is_excluded,
  financial_account_id: l.financial_account_id,
  import_job_id: l.import_job_id,
  matched_transaction_id: l.matched_transaction_id,
  suggested_transaction_id: l.suggested_transaction_id,
  branch_id: branchId,
  business_category_id: l.business_category_id,
});

export const linesOfImport = (state: BankingState, importId: string) =>
  state.lines
    .filter((l) => l.import_job_id === importId)
    .sort((a, b) => a.transaction_date.localeCompare(b.transaction_date) || a.bank_transaction_id.localeCompare(b.bank_transaction_id));

export const reconOfImport = (state: BankingState, importId: string) => state.reconciliations.find((r) => r.import_job_id === importId);

export function lineCounts(lines: StatementLine[]) {
  return {
    matched_count: lines.filter((l) => l.reconciliation_status === "MATCHED" && !l.is_excluded).length,
    unmatched_count: lines.filter((l) => l.reconciliation_status === "UNMATCHED" && !l.is_excluded && !l.is_exception).length,
    discrepancy_count: lines.filter((l) => (l.reconciliation_status === "DISCREPANCY" || l.is_exception) && !l.is_excluded).length,
    exception_count: lines.filter((l) => l.is_exception).length,
    excluded_count: lines.filter((l) => l.is_excluded).length,
    duplicate_count: lines.filter((l) => l.is_duplicate).length,
  };
}

export function importView(state: BankingState, imp: StatementImport) {
  const account = state.accounts.find((a) => a.financial_account_id === imp.financial_account_id);
  const lines = linesOfImport(state, imp.import_job_id);
  const counts = lineCounts(lines);
  const recon = reconOfImport(state, imp.import_job_id);
  return {
    import_job_id: imp.import_job_id,
    financial_account_id: imp.financial_account_id,
    account_name: account?.account_name ?? "",
    branch_id: account?.branch_id ?? null,
    period_start: imp.period_start,
    period_end: imp.period_end,
    received_at: imp.received_at,
    records_total: lines.length,
    matched_count: counts.matched_count,
    unmatched_count: counts.unmatched_count,
    discrepancy_count: counts.discrepancy_count,
    duplicate_count: counts.duplicate_count,
    reconciliation_id: recon?.reconciliation_id ?? null,
    reconciliation_state: recon?.status ?? "NOT_STARTED",
  };
}

export function findImport(state: BankingState, id: string): StatementImport {
  const imp = state.imports.find((i) => i.import_job_id === id);
  if (!imp) throw notFound("Statement");
  return imp;
}

export function findLine(state: BankingState, id: string): StatementLine {
  const line = state.lines.find((l) => l.bank_transaction_id === id);
  if (!line) throw notFound("Statement line");
  return line;
}

/** A line of a signed-off month can't change until the month is reopened */
export function assertLineOpen(state: BankingState, line: StatementLine) {
  const recon = reconOfImport(state, line.import_job_id);
  if (recon?.status === "SIGNED_OFF") throw conflict("PERIOD_LOCKED", "This month is signed off. Reopen it to change its lines.");
}

// ---- Reconciliations ----

export function reconView(state: BankingState, rec: Reconciliation) {
  const account = state.accounts.find((a) => a.financial_account_id === rec.financial_account_id);
  const system = account ? bookBalance(state, account, rec.period_end) : 0;
  const currency = account?.currency ?? "USD";
  // Excluded lines are on the statement but not part of the business's money
  const excluded = rec.import_job_id ? state.lines.filter((l) => l.import_job_id === rec.import_job_id && l.is_excluded).reduce((s, l) => s + l.amount, 0) : 0;
  return {
    reconciliation_id: rec.reconciliation_id,
    financial_account_id: rec.financial_account_id,
    account_name: account?.account_name ?? "",
    import_job_id: rec.import_job_id,
    period_start: rec.period_start,
    period_end: rec.period_end,
    statement_opening_balance: rec.statement_opening_balance,
    statement_closing_balance: rec.statement_closing_balance,
    system_closing_balance: system,
    difference: roundFor(currency, rec.statement_closing_balance - excluded - system),
    status: rec.status,
    is_month_reconciled: rec.status === "SIGNED_OFF",
    review_note: rec.review_note,
    return_note: rec.review_note,
    reopen_reason: rec.reopen_reason,
    reconciled_by_user_id: rec.prepared_by_user_id,
    prepared_by_user_id: rec.prepared_by_user_id,
    signed_off_by_user_id: rec.signed_off_by_user_id,
    submitted_at: rec.submitted_at,
    signed_off_at: rec.signed_off_at,
    created_at: rec.created_at,
  };
}

export function reconDetail(state: BankingState, rec: Reconciliation) {
  const account = state.accounts.find((a) => a.financial_account_id === rec.financial_account_id);
  const lines = rec.import_job_id ? linesOfImport(state, rec.import_job_id) : [];
  return {
    ...reconView(state, rec),
    ...lineCounts(lines),
    lines: lines.map((l) => lineView(l, account?.branch_id ?? null)),
  };
}

export function findRecon(state: BankingState, id: string): Reconciliation {
  const rec = state.reconciliations.find((r) => r.reconciliation_id === id);
  if (!rec) throw notFound("Reconciliation");
  return rec;
}

// ---- Categories and rules ----

export function categoryView(state: BankingState, c: DemoFinancialCategory) {
  const meta = state.categoryMeta[c.category_id];
  return {
    business_category_id: c.category_id,
    business_id: c.business_id,
    category_name: c.category_name,
    category_type: categoryKind(c),
    description: meta?.description ?? null,
    color: c.color,
    is_system: c.is_system,
    is_active: c.is_active,
    created_at: c.created_at,
    updated_at: meta?.updated_at ?? c.created_at,
    used_by_transactions: state.transactions.filter((t) => t.business_category_id === c.category_id && t.status !== "REVERSED").length,
    used_by_bills: 0,
    used_by_receipts: 0,
    used_by_rules: state.rules.filter((r) => r.business_category_id === c.category_id).length,
  };
}

export const ruleView = (db: DemoDb, r: CategoryRule) => ({
  business_category_rule_id: r.business_category_rule_id,
  match_type: r.match_type,
  match_text: r.match_text,
  is_active: r.is_active,
  business_category_id: r.business_category_id,
  category_name: findCategory(db, r.business_category_id)?.category_name ?? "",
  created_by_user_id: r.created_by_user_id,
  created_at: r.created_at,
  applied_count: r.applied_count,
});

export function ruleMatches(rule: Pick<CategoryRule, "match_type" | "match_text">, description: string): boolean {
  const text = description.trim().toLowerCase();
  const needle = rule.match_text.trim().toLowerCase();
  if (!needle) return false;
  if (rule.match_type === "EQUALS") return text === needle;
  if (rule.match_type === "STARTS_WITH") return text.startsWith(needle);
  return text.includes(needle);
}

/** The newest active rule that matches a description */
export const ruleFor = (state: BankingState, description: string) =>
  [...state.rules].filter((r) => r.is_active && ruleMatches(r, description)).sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
