import type { ManagerRow } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import type { CategorisationRule, Reconciliation, ReconciliationLabel, StatementImport, StatementLine } from "@/lib/types/banking";
import type { Currency, FinancialAccountRow } from "@/lib/types/financial-accounts";
import { fill, m, type MessageId } from "./content";
import { linesOfImport, reconOf, type BankingRows } from "./banking-rows";
import {
  accountKey,
  accountReviewCount,
  allowedPeriods,
  balancesOf,
  firstImportedMonth,
  isHighConfidence,
  isNeedReviewLine,
  isLatestSigned,
  isLockedStatus,
  isRuleSuggestion,
  monthReviewCount,
  needsAction,
  reconciliationLabel,
  sortUnits,
  unitsOf,
  type AccountUnit,
} from "./rules";

export type Caller = { user_id: string; user_name: string; is_owner: boolean; branch_id: string | null };

export type Env = {
  rows: BankingRows;
  branches: Branch[];
  managers: ManagerRow[];
  rate: number | null;
  caller: Caller;
};

export type Envelope<T> = { success: boolean; code: string; message: string; data: T | null; timestamp: string };

export type RemoteOutcome<T> =
  | { ok: true; data?: T; rows?: (current: BankingRows) => BankingRows }
  | { ok: false; status: number; code: string; message: string };

export type RemoteMutation<T = unknown> = () => Promise<RemoteOutcome<T>>;

export type Result<T> = { status: number; body: Envelope<T>; rows?: BankingRows; remote?: RemoteMutation<T> };

const envelope = <T,>(success: boolean, code: string, message: string, data: T | null): Envelope<T> => ({ success, code, message, data, timestamp: new Date().toISOString() });

export const ok = <T,>(data: T, rows?: BankingRows, message = "", status = 200, code = "OK"): Result<T> => ({ status, body: envelope(true, code, message, data), rows });
export const created = <T,>(data: T, rows: BankingRows, message: string): Result<T> => ok(data, rows, message, 201, "CREATED");
export const fail = <T = null,>(status: number, code: string, message: string, data: T | null = null, rows?: BankingRows): Result<T> => ({ status, body: envelope(false, code, message, data), rows });
export const withRemote = <T,>(result: Result<T>, remote: RemoteMutation<T>): Result<T> => ({ ...result, remote });

export const tooLong = (field: string): Result<never> => fail(400, "VALIDATION_FAILED", "", { [field]: null } as never);

export const invalid = (errors: Record<string, MessageId>): Result<never> => fail(400, "VALIDATION_FAILED", m[Object.values(errors)[0]] ?? m.M55, errors as never);

export const notFound = (env: Env): Result<null> => fail(404, "NOT_FOUND", env.caller.is_owner ? m.M29Owner : m.M29Manager);
export const forbidden = (): Result<null> => fail(403, "FORBIDDEN", m.M47);
export const invalidState = (message: string = m.M48, rows?: BankingRows): Result<null> => fail(409, "INVALID_STATE", message, null, rows);
export const serverError = (): Result<null> => fail(500, "INTERNAL_ERROR", m.M55);
export const unauthorised = (): Result<null> => fail(401, "UNAUTHORISED", "");

export function readGuard(env: Env): Result<null> | null {
  void env;
  return null;
}

export function writeGuard(env: Env): Result<null> | null {
  void env;
  return null;
}

// ---- Scope ----------------------------------------------------------------------------------------------------------
export const branchOf = (env: Env, id: string | null) => (id === null ? undefined : env.branches.find((branch) => branch.branch_id === id));
export const branchName = (env: Env, id: string | null) => (id === null ? null : (branchOf(env, id)?.branch_name ?? null));

export function inScope(env: Env, account: FinancialAccountRow): boolean {
  if (env.caller.is_owner) return true;
  const branch = branchOf(env, account.branch_id);
  return account.branch_id !== null && account.branch_id === env.caller.branch_id && (branch ? branch.is_active === true : true);
}

export function scopedAccounts(env: Env, branch_id?: string | null): FinancialAccountRow[] {
  return env.rows.accounts.filter((a) => inScope(env, a) && (!env.caller.is_owner || !branch_id || a.branch_id === branch_id));
}

export const scopedUnits = (env: Env, branch_id?: string | null) => unitsOf(scopedAccounts(env, branch_id));

/** The unit of a route id, when it is in scope */
export function unitById(env: Env, id: string): AccountUnit | undefined {
  return unitsOf(env.rows.accounts.filter((a) => accountKey(a) === id)).find((unit) => inScope(env, unit.head));
}

export const accountIdsOf = (unit: AccountUnit) => unit.rows.map((a) => a.financial_account_id);

export function userName(env: Env, user_id: string | null): string | null {
  if (user_id === null) return null;
  if (user_id === env.caller.user_id) return env.caller.user_name;
  return env.managers.find((row) => row.user.user_id === user_id)?.user.user_name ?? env.caller.user_name;
}

// ---- Shapes -----------------------------------------------------------------------------------------------------------
export type BalanceDto = { financial_account_id: string; currency: Currency; opening_balance: number; current_balance: number };

export type AccountDto = {
  /** A till's `till_group_id` */
  financial_account_id: string;
  account_name: string;
  account_type: FinancialAccountRow["account_type"];
  provider: FinancialAccountRow["provider"];
  account_number_last4: string | null;
  currency: Currency | null;
  balances: BalanceDto[];
  opening_balance_date: string;
  branch_id: string | null;
  branch_name: string | null;
  branch_is_active: boolean | null;
  is_active: boolean;
  created_at: string;
  deactivated_at: string | null;
  reconciliation_label: ReconciliationLabel;
  allowed_periods: string[] | null;
};

export function reviewCount(rows: BankingRows, unit: AccountUnit): number {
  const ids = accountIdsOf(unit);
  const months = rows.imports.filter((imp) => ids.includes(imp.financial_account_id)).map((imp) => ({ import_status: imp.import_status, current_step: imp.current_step, lines: linesOfImport(rows, imp.statement_import_id) }));
  return accountReviewCount(months);
}

export function labelOf(env: Env, unit: AccountUnit): ReconciliationLabel {
  const ids = accountIdsOf(unit);
  return reconciliationLabel({
    unit,
    reconciliations: env.rows.reconciliations.filter((r) => ids.includes(r.financial_account_id)),
    review_count: reviewCount(env.rows, unit),
    till_status: null,
  });
}

export function toAccount(env: Env, unit: AccountUnit): AccountDto {
  const h = unit.head;
  const till = h.account_type === "CASH_TILL";
  return {
    financial_account_id: unit.id,
    account_name: h.account_name,
    account_type: h.account_type,
    provider: till ? null : h.provider,
    account_number_last4: till ? null : h.account_number_last4,
    currency: till ? null : h.currency,
    balances: unit.rows.map((a) => ({ financial_account_id: a.financial_account_id, currency: a.currency, opening_balance: a.opening_balance, current_balance: a.current_balance })),
    opening_balance_date: h.opening_balance_date,
    branch_id: h.branch_id,
    branch_name: branchName(env, h.branch_id),
    branch_is_active: h.branch_id === null ? null : (branchOf(env, h.branch_id)?.is_active ?? true),
    is_active: h.is_active,
    created_at: h.created_at,
    deactivated_at: h.deactivated_at,
    reconciliation_label: labelOf(env, unit),
    allowed_periods: till ? null : allowedPeriodsOf(env.rows, unit),
  };
}

function allowedPeriodsOf(rows: BankingRows, unit: AccountUnit): string[] {
  const ids = accountIdsOf(unit);
  return allowedPeriods({
    first_imported_month: firstImportedMonth(rows.imports, ids),
    has_signed_off: rows.reconciliations.some((r) => ids.includes(r.financial_account_id) && r.status === "SIGNED_OFF"),
  });
}

export type LineDto = StatementLine & {
  suggested_category_name: string | null;
  category_name: string | null;
  is_rule_suggestion: boolean;
  is_high_confidence: boolean;
  /** Has a category but no record in the books yet: the record is created when the statement is completed */
  record_pending: boolean;
  matched_record: { matched_record_type: string; matched_record_id: string; label: string; category_name: string | null; reference_number: string | null; date: string } | null;
  duplicate_of: { line_date: string; description: string; reference_number: string | null; amount: number } | null;
  is_locked: boolean;
  financial_account_id: string;
  account_id: string;
  account_name: string;
  branch_name: string | null;
  currency: Currency;
  period_month: string;
};

const categoryName = (rows: BankingRows, id: string | null) => (id === null ? null : (rows.categories.find((c) => c.transaction_category_id === id)?.category_name ?? null));

export function toLine(env: Env, line: StatementLine): LineDto | null {
  const { rows } = env;
  const imp = rows.imports.find((i) => i.statement_import_id === line.statement_import_id);
  const account = imp ? rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
  if (!imp || !account) return null;
  const rec = reconOf(rows, imp.reconciliation_id);
  let matched: LineDto["matched_record"] = null;
  if (line.matched_record_type && line.matched_record_id) {
    if (line.matched_record_type === "TRANSACTION") {
      const tx = rows.transactions.find((t) => t.transaction_id === line.matched_record_id);
      if (tx) matched = { matched_record_type: "TRANSACTION", matched_record_id: tx.transaction_id, label: tx.description, category_name: categoryName(rows, tx.transaction_category_id), reference_number: tx.reference_number, date: tx.transaction_date };
    }
  }
  const dup = line.duplicate_of_line_id ? rows.lines.find((l) => l.statement_line_id === line.duplicate_of_line_id) : undefined;
  return {
    ...line,
    suggested_category_name: categoryName(rows, line.suggested_category_id),
    category_name: categoryName(rows, line.transaction_category_id),
    is_rule_suggestion: isRuleSuggestion(line),
    is_high_confidence: isHighConfidence(line),
    record_pending: line.match_status === "NEW" && !rows.transactions.some((t) => t.statement_line_id === line.statement_line_id),
    matched_record: matched,
    duplicate_of: dup ? { line_date: dup.line_date, description: dup.description, reference_number: dup.reference_number, amount: dup.amount } : null,
    is_locked: isLockedStatus(rec?.status),
    financial_account_id: account.financial_account_id,
    account_id: accountKey(account),
    account_name: account.account_name,
    branch_name: branchName(env, account.branch_id),
    currency: account.currency,
    period_month: imp.period_month,
  };
}

export type ImportDto = StatementImport & {
  account_id: string;
  account_name: string;
  account_number_last4: string | null;
  provider: FinancialAccountRow["provider"];
  account_currency: Currency;
  imported_by_name: string | null;
  account_branch_id: string | null;
  account_is_active: boolean;
  review_count: number;
  reconciliation_status: Reconciliation["status"] | null;
  is_latest_signed_off: boolean;
  file_check: {
    rows: number;
    period_month: string;
    currency_matches: boolean;
    opening_balance_matches: boolean;
    statement_opening_balance: number | null;
    expected_opening_balance: number;
    duplicates: number;
    before_as_of: number;
  };
  totals: { lines_read: number; high_confidence: number; need_review: number; duplicates_excluded: number; in_review: number; fixed: number; still_to_fix: number; rules_saved: number };
};

export function toImport(env: Env, imp: StatementImport): ImportDto | null {
  const { rows } = env;
  const account = rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id);
  if (!account) return null;
  const lines = linesOfImport(rows, imp.statement_import_id);
  const counted = lines.filter((l) => !l.is_duplicate);
  const high = counted.filter(isHighConfidence);
  const fixed = counted.filter((l) => l.review_status === "FIXED");
  const expected = expectedOpening(rows, account, imp.period_month);
  const rec = reconOf(rows, imp.reconciliation_id);
  return {
    ...imp,
    account_id: accountKey(account),
    account_name: account.account_name,
    account_number_last4: account.account_number_last4,
    provider: account.provider,
    account_currency: account.currency,
    imported_by_name: userName(env, imp.imported_by),
    account_branch_id: account.branch_id,
    account_is_active: account.is_active,
    review_count: monthReviewCount(lines, imp.current_step),
    reconciliation_status: rec?.status ?? null,
    is_latest_signed_off: rec ? isLatestSigned(rec, rows.reconciliations) : false,
    file_check: {
      rows: imp.line_count,
      period_month: imp.period_month,
      currency_matches: imp.currency === account.currency,
      opening_balance_matches: imp.statement_opening_balance === null || imp.statement_opening_balance === expected,
      statement_opening_balance: imp.statement_opening_balance,
      expected_opening_balance: expected,
      duplicates: imp.duplicate_count,
      before_as_of: imp.before_as_of_count,
    },
    totals: {
      lines_read: imp.line_count,
      high_confidence: high.length,
      need_review: counted.filter(isNeedReviewLine).length,
      duplicates_excluded: imp.duplicate_count,
      in_review: counted.length,
      fixed: fixed.length,
      still_to_fix: counted.length - fixed.length,
      rules_saved: lines.filter((l) => rows.rule_saved_line_ids.includes(l.statement_line_id)).length,
    },
  };
}

function expectedOpening(rows: BankingRows, account: FinancialAccountRow, period_month: string): number {
  let total = Math.round(account.opening_balance * 100);
  for (const t of rows.transactions) if (t.financial_account_id === account.financial_account_id && t.transaction_date < period_month) total += Math.round(t.amount * 100);
  return total / 100;
}

export type ReconciliationDto = Reconciliation & {
  statement_import_id: string | null;
  account_id: string;
  account_name: string;
  currency: Currency;
  difference: number;
  needs_action: number;
  counts: { all: number; needs_action: number; matched: number; new: number };
  submitted_by_name: string | null;
  returned_by_name: string | null;
  opening_balance_date: string;
};

export function toReconciliation(env: Env, rec: Reconciliation): ReconciliationDto | null {
  const { rows } = env;
  const account = rows.accounts.find((a) => a.financial_account_id === rec.financial_account_id);
  const imp = rows.imports.find((i) => i.reconciliation_id === rec.reconciliation_id);
  if (!account) return null;
  const all = imp ? linesOfImport(rows, imp.statement_import_id) : [];
  const counted = all.filter((l) => !l.is_duplicate);
  const opening = imp?.statement_opening_balance ?? expectedOpening(rows, account, rec.period_month);
  const { statement_closing, book_closing, difference } = balancesOf(opening, all, account);
  return {
    ...rec,
    statement_closing_balance: statement_closing,
    book_closing_balance: book_closing,
    statement_import_id: imp?.statement_import_id ?? null,
    account_id: accountKey(account),
    account_name: account.account_name,
    currency: account.currency,
    difference,
    needs_action: needsAction(counted),
    counts: {
      all: counted.length,
      needs_action: needsAction(counted),
      matched: counted.filter((l) => l.match_status === "MATCHED").length,
      new: counted.filter((l) => l.match_status === "NEW").length,
    },
    submitted_by_name: userName(env, rec.submitted_by),
    returned_by_name: userName(env, rec.returned_by),
    opening_balance_date: account.opening_balance_date,
  };
}

/** The reconciliation of an import or a route id, when its account is in scope */
export function reconInScope(env: Env, id: string): Reconciliation | undefined {
  const rec = reconOf(env.rows, id);
  const account = rec ? env.rows.accounts.find((a) => a.financial_account_id === rec.financial_account_id) : undefined;
  return rec && account && inScope(env, account) ? rec : undefined;
}

export function importInScope(env: Env, id: string): StatementImport | undefined {
  const imp = env.rows.imports.find((i) => i.statement_import_id === id);
  const account = imp ? env.rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
  return imp && account && inScope(env, account) ? imp : undefined;
}

export const messageFor = (id: MessageId, values: Record<string, string | number> = {}) => fill(m[id], values);
export const ruleOf = (rows: BankingRows, id: string | null): CategorisationRule | undefined => rows.rules.find((r) => r.rule_id === id);
export { sortUnits };
