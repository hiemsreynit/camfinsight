import type {
  CategorisationRule,
  Reconciliation,
  StatementImport,
  StatementLine,
  TransactionCategory,
  MatchedRecordType,
} from "@/lib/types/banking";
import type { FinancialAccountRow } from "@/lib/types/financial-accounts";
import type { TransactionRow } from "@/lib/types/transactions";
import { accountKey, balancesOf, reconcileLines, reconciliationStatusOf, reviewStatusOf, sumAmounts, wouldPost } from "./rules";

export type BankingRows = {
  accounts: FinancialAccountRow[];
  transactions: TransactionRow[];
  categories: TransactionCategory[];
  rules: CategorisationRule[];
  imports: StatementImport[];
  lines: StatementLine[];
  reconciliations: Reconciliation[];
  rule_saved_line_ids: string[];
};

/** Timestamp for local candidate calculations; persisted timestamps come from the API. */
export const NOW = new Date().toISOString();

export function openingFor(account: FinancialAccountRow, transactions: TransactionRow[], period_month: string): number {
  return sumAmounts(
    [account.opening_balance, ...transactions.filter((t) => t.financial_account_id === account.financial_account_id && t.transaction_date < period_month).map((t) => t.amount)],
    account.currency,
  );
}

export const accountRowsOf = (rows: BankingRows, id: string) => rows.accounts.filter((a) => accountKey(a) === id);
export const importOf = (rows: BankingRows, id: string) => rows.imports.find((i) => i.statement_import_id === id);
export const reconOf = (rows: BankingRows, id: string | null) => (id === null ? undefined : rows.reconciliations.find((r) => r.reconciliation_id === id));
export const linesOfImport = (rows: BankingRows, import_id: string) => rows.lines.filter((l) => l.statement_import_id === import_id);

const replaceBy = <T>(list: T[], same: (row: T) => boolean, change: (row: T) => T): T[] => list.map((row) => (same(row) ? change(row) : row));

export type Actor = { user_id: string };

const lineOf = (rows: BankingRows, id: string) => rows.lines.find((l) => l.statement_line_id === id);
const accountOfLine = (rows: BankingRows, line: StatementLine) => {
  const imp = importOf(rows, line.statement_import_id);
  const account = imp ? rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
  return imp && account ? { imp, account } : null;
};

/** Whether a transaction was already posted from the line */
export const isPosted = (rows: BankingRows, line_id: string) => rows.transactions.some((t) => t.statement_line_id === line_id);

export function restatus(rows: BankingRows, ids: (string | null)[]): BankingRows {
  const touched = new Set(ids.filter((id): id is string => id !== null));
  if (touched.size === 0) return rows;
  return { ...rows, transactions: rows.transactions.map((t) => (touched.has(t.transaction_id) ? { ...t, reconciliation_status: reconciliationStatusOf(t, rows.lines) } : t)) };
}

/** The transaction a line is matched or suggested to, if its record is a transaction */
const recordTransactionOf = (line: StatementLine) => (line.matched_record_type === "TRANSACTION" ? line.matched_record_id : null);

export function postLine(rows: BankingRows, line_id: string, category_id: string, source: "AI" | "RULE" | "USER", actor: Actor, rate: number | null): BankingRows {
  const line = lineOf(rows, line_id);
  const found = line ? accountOfLine(rows, line) : null;
  if (!line || !found || line.is_duplicate) return rows;
  const wasPosted = isPosted(rows, line_id);
  const post = wouldPost(line, wasPosted);
  if (post && (rate === null || rate <= 0)) return rows;
  let next = rows;
  let match_status = line.match_status;
  let review_status: StatementLine["review_status"] = line.match_status === "SUGGESTED" ? "TO_CONFIRM" : "FIXED";
  const touched: (string | null)[] = [recordTransactionOf(line)];
  if (post) {
    void rate;
    match_status = "NEW";
    review_status = "FIXED";
  } else if (wasPosted) {
    next = { ...next, transactions: replaceBy(next.transactions, (t) => t.statement_line_id === line_id, (t) => ({ ...t, transaction_category_id: category_id })) };
  } else if (line.match_status === "MATCHED" && line.matched_record_type === "TRANSACTION") {
    next = { ...next, transactions: replaceBy(next.transactions, (t) => t.transaction_id === line.matched_record_id && t.transaction_category_id === null, (t) => ({ ...t, transaction_category_id: category_id })) };
  }
  next = {
    ...next,
    lines: replaceBy(next.lines, (l) => l.statement_line_id === line_id, (l) => ({ ...l, transaction_category_id: category_id, category_source: source, review_status, match_status, categorised_by: actor.user_id, categorised_at: NOW })),
  };
  return refreshRecon(restatus(next, touched), found.imp.statement_import_id);
}

export function refreshRecon(rows: BankingRows, import_id: string): BankingRows {
  const imp = importOf(rows, import_id);
  const account = imp ? rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
  if (!imp || !account || imp.reconciliation_id === null) return rows;
  const opening = imp.statement_opening_balance ?? openingFor(account, rows.transactions, imp.period_month);
  const { statement_closing, book_closing } = balancesOf(opening, linesOfImport(rows, import_id), account);
  return {
    ...rows,
    reconciliations: replaceBy(rows.reconciliations, (r) => r.reconciliation_id === imp.reconciliation_id, (r) => ({ ...r, statement_closing_balance: statement_closing, book_closing_balance: book_closing })),
    imports: replaceBy(rows.imports, (i) => i.statement_import_id === import_id, (i) => ({ ...i, statement_closing_balance: statement_closing })),
  };
}

export function recategorise(rows: BankingRows, transaction_id: string, category_id: string, actor: Actor): BankingRows {
  const tx = rows.transactions.find((t) => t.transaction_id === transaction_id);
  if (!tx) return rows;
  return {
    ...rows,
    transactions: replaceBy(rows.transactions, (t) => t.transaction_id === transaction_id, (t) => ({ ...t, transaction_category_id: category_id })),
    lines: replaceBy(rows.lines, (l) => l.statement_line_id === tx.statement_line_id, (l) => ({ ...l, transaction_category_id: category_id, category_source: "USER" as const, review_status: "FIXED" as const, categorised_by: actor.user_id, categorised_at: NOW })),
  };
}

export const categorySourceFor = (line: Pick<StatementLine, "suggested_category_id" | "applied_rule_id">, category_id: string): "AI" | "RULE" | "USER" =>
  category_id === line.suggested_category_id ? (line.applied_rule_id !== null ? "RULE" : "AI") : "USER";

/** Whether the line took its category from a person, a rule or the AI, for the source the match actions keep */
const sourceFor = (line: StatementLine, chosen: string | null): "AI" | "RULE" | "USER" => (line.transaction_category_id === null && chosen !== null ? "USER" : (line.category_source ?? "USER"));

function recordCategory(rows: BankingRows, line: StatementLine, category_id: string | null, actor: Actor): BankingRows {
  const category = line.transaction_category_id ?? category_id;
  if (category === null) return rows;
  const record = line.matched_record_type === "TRANSACTION" ? line.matched_record_id : null;
  return {
    ...rows,
    transactions: record ? replaceBy(rows.transactions, (t) => t.transaction_id === record && t.transaction_category_id === null, (t) => ({ ...t, transaction_category_id: category })) : rows.transactions,
    lines: replaceBy(rows.lines, (l) => l.statement_line_id === line.statement_line_id, (l) => ({
      ...l,
      transaction_category_id: category,
      category_source: sourceFor(line, category_id),
      categorised_by: line.transaction_category_id === null ? actor.user_id : l.categorised_by,
      categorised_at: line.transaction_category_id === null ? NOW : l.categorised_at,
    })),
  };
}

export function confirmMatch(rows: BankingRows, line_id: string, category_id: string | null, actor: Actor): BankingRows {
  const line = lineOf(rows, line_id);
  if (!line || line.match_status !== "SUGGESTED") return rows;
  const withCategory = recordCategory(rows, line, category_id, actor);
  const next = { ...withCategory, lines: replaceBy(withCategory.lines, (l) => l.statement_line_id === line_id, (l) => ({ ...l, match_status: "MATCHED" as const, review_status: "FIXED" as const })) };
  return refreshRecon(restatus(next, [recordTransactionOf(line)]), line.statement_import_id);
}

export function linkRecord(rows: BankingRows, line_id: string, record: { type: MatchedRecordType; id: string }, category_id: string | null, actor: Actor): BankingRows {
  const line = lineOf(rows, line_id);
  // A line that only has a category kept on it (no record yet) can still be linked to a record that exists
  if (!line || (line.match_status !== "UNMATCHED" && !(line.match_status === "NEW" && !isPosted(rows, line_id)))) return rows;
  const linked = { ...line, match_status: "MATCHED" as const, matched_record_type: record.type, matched_record_id: record.id };
  const withMatch = { ...rows, lines: replaceBy(rows.lines, (l) => l.statement_line_id === line_id, () => ({ ...linked, review_status: "FIXED" as const })) };
  const next = recordCategory(withMatch, linked, category_id, actor);
  return refreshRecon(restatus(next, [recordTransactionOf(linked)]), line.statement_import_id);
}

export function createFromLine(rows: BankingRows, line_id: string, category_id: string | null, actor: Actor, rate: number | null): BankingRows {
  const line = lineOf(rows, line_id);
  const category = line ? (line.transaction_category_id ?? category_id) : null;
  if (!line || line.match_status !== "UNMATCHED" || category === null || rate === null || rate <= 0) return rows;
  const found = accountOfLine(rows, line);
  if (!found || isPosted(rows, line_id)) return rows;
  const posted = rows;
  const next = {
    ...posted,
    lines: replaceBy(posted.lines, (l) => l.statement_line_id === line_id, (l) => ({
      ...l,
      transaction_category_id: category,
      category_source: sourceFor(line, category_id),
      review_status: "FIXED" as const,
      match_status: "NEW" as const,
      categorised_by: line.transaction_category_id === null ? actor.user_id : l.categorised_by,
      categorised_at: line.transaction_category_id === null ? NOW : l.categorised_at,
    })),
  };
  return refreshRecon(next, found.imp.statement_import_id);
}

export function declineMatch(rows: BankingRows, line_id: string, actor: Actor, rate: number | null): BankingRows {
  const line = lineOf(rows, line_id);
  if (!line || line.match_status !== "SUGGESTED") return rows;
  const suggested = recordTransactionOf(line);
  const cleared = { ...line, match_status: "UNMATCHED" as const, matched_record_type: null, matched_record_id: null };
  const base = { ...rows, lines: replaceBy(rows.lines, (l) => l.statement_line_id === line_id, () => ({ ...cleared, review_status: reviewStatusOf(cleared) })) };
  if (line.transaction_category_id === null) return refreshRecon(restatus(base, [suggested]), line.statement_import_id);
  const posted = createFromLine(base, line_id, line.transaction_category_id, actor, rate);
  return restatus(posted, [suggested]);
}

export function unlinkLine(rows: BankingRows, line_id: string): BankingRows {
  const line = lineOf(rows, line_id);
  if (!line || line.match_status !== "MATCHED") return rows;
  const unlinked_record_id = line.matched_record_type === "TRANSACTION" ? line.matched_record_id : line.unlinked_record_id;
  const cleared = { ...line, match_status: "UNMATCHED" as const, matched_record_type: null, matched_record_id: null, unlinked_record_id };
  const next = { ...rows, lines: replaceBy(rows.lines, (l) => l.statement_line_id === line_id, () => ({ ...cleared, review_status: reviewStatusOf(cleared) })) };
  return refreshRecon(restatus(next, [recordTransactionOf(line)]), line.statement_import_id);
}

// ---- Rules ---------------------------------------------------------------------------------------------------------
export const toggleRule = (rows: BankingRows, rule_id: string, is_active: boolean): BankingRows => ({ ...rows, rules: replaceBy(rows.rules, (r) => r.rule_id === rule_id, (r) => ({ ...r, is_active })) });

export const setImportStep = (rows: BankingRows, import_id: string, current_step: StatementImport["current_step"]): BankingRows => ({
  ...rows,
  imports: replaceBy(rows.imports, (i) => i.statement_import_id === import_id, (i) => ({ ...i, current_step })),
});

function setRecon(rows: BankingRows, rec_id: string, change: (r: Reconciliation) => Reconciliation, importStatus?: StatementImport["import_status"]): BankingRows {
  return {
    ...rows,
    reconciliations: replaceBy(rows.reconciliations, (r) => r.reconciliation_id === rec_id, change),
    imports: importStatus ? replaceBy(rows.imports, (i) => i.reconciliation_id === rec_id, (i) => ({ ...i, import_status: importStatus })) : rows.imports,
  };
}

export const submitRecon = (rows: BankingRows, rec_id: string, actor: Actor): BankingRows => setRecon(rows, rec_id, (r) => ({ ...r, status: "SUBMITTED", submitted_by: actor.user_id, submitted_at: NOW, returned_by: null, returned_at: null }));
export const signOffRecon = (rows: BankingRows, rec_id: string, actor: Actor): BankingRows => setRecon(rows, rec_id, (r) => ({ ...r, status: "SIGNED_OFF", signed_off_by: actor.user_id, signed_off_at: NOW }), "COMPLETED");
export const returnRecon = (rows: BankingRows, rec_id: string, actor: Actor, reason: string): BankingRows => setRecon(rows, rec_id, (r) => ({ ...r, status: "RETURNED", returned_by: actor.user_id, returned_at: NOW, return_reason: reason.trim() }));
export const reopenRecon = (rows: BankingRows, rec_id: string, actor: Actor): BankingRows => setRecon(rows, rec_id, (r) => ({ ...r, status: "DRAFT", signed_off_by: null, signed_off_at: null, reopened_by: actor.user_id, reopened_at: NOW }), "NEEDS_REVIEW");

export function deleteImport(rows: BankingRows, import_id: string): BankingRows {
  const imp = importOf(rows, import_id);
  if (!imp) return rows;
  const others = rows.imports.some((i) => i.statement_import_id !== import_id && i.reconciliation_id === imp.reconciliation_id && imp.reconciliation_id !== null);
  return {
    ...rows,
    imports: rows.imports.filter((i) => i.statement_import_id !== import_id),
    lines: rows.lines.filter((l) => l.statement_import_id !== import_id),
    reconciliations: rows.reconciliations.filter((r) => others || r.reconciliation_id !== imp.reconciliation_id),
  };
}

/** The lines a reconcile run counts for an import, with its account. */
export function reconcileFacts(rows: BankingRows, import_id: string) {
  const imp = importOf(rows, import_id);
  const account = imp ? rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
  if (!imp || !account) return null;
  const lines = reconcileLines(linesOfImport(rows, import_id));
  const opening = imp.statement_opening_balance ?? openingFor(account, rows.transactions, imp.period_month);
  return { imp, account, lines, opening, ...balancesOf(opening, linesOfImport(rows, import_id), account) };
}
