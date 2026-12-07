import { dayDifference, lastDayOf, phnomPenhDay, phnomPenhMonth } from "@/lib/format";
import type { FinanceRows } from "@/lib/finance-rows";
import { convert, decimalsOf, roundHalfUp, toUsd } from "@/lib/money";
import type { Bill, BillPayment } from "@/lib/types/bills";
import type { CategorizationRule, FinancialCategory } from "@/lib/types/financial-categories";
import type { Currency, FinancialAccount } from "@/lib/types/financial-accounts";
import type { Reconciliation, StatementLine } from "@/lib/types/reconciliations";
import type { Transaction } from "@/lib/types/transactions";

export type LineInput = { quantity: number; unit_price: number };

export const lineAmount = (quantity: number, unit_price: number, currency: Currency) => roundHalfUp(quantity * unit_price, decimalsOf(currency));

export function totalsOf(lines: LineInput[], tax_rate: number, currency: Currency) {
  const subtotal = roundHalfUp(lines.reduce((sum, line) => sum + lineAmount(line.quantity, line.unit_price, currency), 0), decimalsOf(currency));
  const tax_amount = roundHalfUp((subtotal * tax_rate) / 100, decimalsOf(currency));
  return { subtotal, tax_amount, total_amount: roundHalfUp(subtotal + tax_amount, decimalsOf(currency)) };
}

export const paymentInBillCurrency = (payment: Pick<BillPayment, "original_amount" | "original_currency" | "exchange_rate">, currency: Currency) =>
  convert(payment.original_amount, payment.original_currency, currency, payment.exchange_rate);

export const activePayments = (payments: BillPayment[], bill_id: string) => payments.filter((payment) => payment.bill_id === bill_id && payment.status === "ACTIVE");

/** What is paid on the bill, in its currency, from its active payments */
export function paidOf(bill: Pick<Bill, "bill_id" | "currency">, payments: BillPayment[]): number {
  return roundHalfUp(
    activePayments(payments, bill.bill_id).reduce((sum, payment) => sum + paymentInBillCurrency(payment, bill.currency), 0),
    decimalsOf(bill.currency),
  );
}

export function balanceAfter(total_amount: number, paid: number, currency: Currency): number {
  const left = roundHalfUp(total_amount - paid, decimalsOf(currency));
  return left < (currency === "USD" ? 0.01 : 1) ? 0 : left;
}

export function statusFor(total_amount: number, paid: number, currency: Currency): "OPEN" | "PARTIALLY_PAID" | "PAID" {
  if (balanceAfter(total_amount, paid, currency) === 0 && paid > 0) return "PAID";
  return paid > 0 ? "PARTIALLY_PAID" : "OPEN";
}

export const billUsd = (bill: Pick<Bill, "currency" | "exchange_rate">, amount: number) => toUsd(amount, bill.currency, bill.exchange_rate);

/** Whether a rule's text matches a description, ignoring letter case and outer spaces */
export function ruleMatches(rule: Pick<CategorizationRule, "match_type" | "match_text">, text: string): boolean {
  const wanted = rule.match_text.trim().toLowerCase();
  const found = text.trim().toLowerCase();
  if (wanted === "") return false;
  if (rule.match_type === "EQUALS") return found === wanted;
  if (rule.match_type === "STARTS_WITH") return found.startsWith(wanted);
  return found.includes(wanted);
}

export function categoryFor(
  text: string,
  rules: CategorizationRule[],
  categories: Pick<FinancialCategory, "category_id" | "is_active" | "is_system">[],
): { category_id: string; rule_id: string } | null {
  const usable = (rule: CategorizationRule) => {
    const category = categories.find((row) => row.category_id === rule.category_id);
    return rule.is_active && category !== undefined && category.is_active && !category.is_system;
  };
  // Newest first; two rules made at the same moment: the one added later
  const newest = rules
    .map((rule, index) => ({ rule, index }))
    .filter(({ rule }) => usable(rule) && ruleMatches(rule, text))
    .sort((a, b) => Date.parse(b.rule.created_at) - Date.parse(a.rule.created_at) || b.index - a.index)[0];
  return newest ? { category_id: newest.rule.category_id, rule_id: newest.rule.rule_id } : null;
}

/** Today: current day in Phnom Penh */
export const TODAY = phnomPenhDay(new Date());
export const THIS_MONTH = phnomPenhMonth(new Date());

export type DisplayedStatus = "DRAFT" | "OPEN" | "PARTIALLY_PAID" | "OVERDUE" | "PAID" | "CANCELLED";

export const daysToDue = (bill: Pick<Bill, "due_date">, today = TODAY) => (bill.due_date ? dayDifference(today, bill.due_date) : null);

export function displayedStatus(bill: Pick<Bill, "status" | "balance_due" | "due_date">, today = TODAY): DisplayedStatus {
  if ((bill.status === "OPEN" || bill.status === "PARTIALLY_PAID") && bill.balance_due > 0 && bill.due_date && bill.due_date < today) return "OVERDUE";
  return bill.status;
}

export const overdueDays = (bill: Pick<Bill, "status" | "balance_due" | "due_date">, today = TODAY) =>
  displayedStatus(bill, today) === "OVERDUE" ? -(daysToDue(bill, today) ?? 0) : 0;

export function isDueSoon(bill: Pick<Bill, "status" | "balance_due" | "due_date">, today = TODAY): boolean {
  const days = daysToDue(bill, today);
  return (bill.status === "OPEN" || bill.status === "PARTIALLY_PAID") && bill.balance_due > 0 && days !== null && days >= 0 && days <= 7;
}

export const isUnpaid = (bill: Pick<Bill, "status" | "balance_due">) => (bill.status === "OPEN" || bill.status === "PARTIALLY_PAID") && bill.balance_due > 0;

const inBranch = (row: { branch_id?: string | null }, scopeBranch: string | null) => scopeBranch === null || row.branch_id === scopeBranch;
const cents = (usd: number) => Math.round(usd * 100);
const fromCents = (value: number) => value / 100;

export const balanceUsd = (bill: Bill) => (isUnpaid(bill) ? billUsd(bill, bill.balance_due) : 0);

export type BillCards = {
  unpaid: { usd_equivalent: number; count: number };
  overdue: { usd_equivalent: number; count: number; first: Bill | null };
  due_7_days: { usd_equivalent: number; count: number; first: Bill | null };
  paid_in_month: { usd_equivalent: number; bill_count: number };
};

export function billCards(rows: FinanceRows, scopeBranch: string | null, today = TODAY): BillCards {
  const bills = rows.bills.filter((bill) => inBranch(bill, scopeBranch));
  const unpaid = bills.filter(isUnpaid);
  const sum = (list: Bill[]) => fromCents(list.reduce((total, bill) => total + cents(balanceUsd(bill)), 0));
  const overdue = unpaid.filter((bill) => displayedStatus(bill, today) === "OVERDUE").sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const soon = unpaid.filter((bill) => isDueSoon(bill, today)).sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
  const month = phnomPenhMonth(`${today}T12:00:00+07:00`);
  const paid = rows.payments.filter((payment) => payment.status === "ACTIVE" && payment.payment_date.startsWith(month) && bills.some((bill) => bill.bill_id === payment.bill_id));
  return {
    unpaid: { usd_equivalent: sum(unpaid), count: unpaid.length },
    overdue: { usd_equivalent: sum(overdue), count: overdue.length, first: overdue[0] ?? null },
    due_7_days: { usd_equivalent: sum(soon), count: soon.length, first: soon[0] ?? null },
    paid_in_month: {
      usd_equivalent: fromCents(paid.reduce((total, payment) => total + cents(payment.usd_equivalent), 0)),
      bill_count: new Set(paid.map((payment) => payment.bill_id)).size,
    },
  };
}

export function openBillsOf(rows: FinanceRows, branch_id: string): { count: number; total: number } {
  const open = rows.bills.filter((bill) => bill.branch_id === branch_id && isUnpaid(bill));
  return { count: open.length, total: fromCents(open.reduce((total, bill) => total + cents(balanceUsd(bill)), 0)) };
}

export type BadgeCounts = { bills: number; receipts: number; reconciliations: number };

export function badgeCounts(rows: FinanceRows, scopeBranch: string | null, owner: boolean): BadgeCounts {
  const accountsInScope = new Set(rows.accounts.filter((account) => scopeBranch === null || account.branch_id === scopeBranch).map((account) => account.financial_account_id));
  return {
    bills: rows.bills.filter((bill) => inBranch(bill, scopeBranch) && isUnpaid(bill)).length,
    receipts: rows.receipts.filter((receipt) => inBranch(receipt, scopeBranch) && (receipt.status === "NEEDS_REVIEW" || receipt.status === "POSSIBLE_DUPLICATE")).length,
    reconciliations: rows.reconciliations.filter(
      (rec) => accountsInScope.has(rec.financial_account_id) && (owner ? rec.status === "SUBMITTED" : rec.status === "RETURNED"),
    ).length,
  };
}

export function monthFigures(rows: FinanceRows, scopeBranch: string | null, month: string): { revenue: number; expenses: number } {
  let revenue = 0;
  let expenses = 0;
  for (const t of rows.transactions) {
    if (!inBranch(t, scopeBranch) || !t.transaction_date.startsWith(month)) continue;
    if (t.transaction_type === "INCOME") revenue += cents(t.usd_equivalent);
    if (t.transaction_type === "EXPENSE") expenses += cents(t.usd_equivalent);
  }
  return { revenue: fromCents(revenue), expenses: fromCents(expenses) };
}

/** The change of `current` on `previous`, in percent to one decimal; null when there was nothing before */
export const changePercent = (current: number, previous: number): number | null => (previous === 0 ? null : Math.round(((current - previous) / previous) * 1000) / 10);

export type CategoryShare = { category_id: string; usd_equivalent: number; share_percent: number };

export function expensesByCategory(rows: FinanceRows, scopeBranch: string | null, month: string): { total_usd: number; items: CategoryShare[] } {
  const totals = new Map<string, number>();
  for (const t of rows.transactions) {
    if (t.transaction_type !== "EXPENSE" || !inBranch(t, scopeBranch) || !t.transaction_date.startsWith(month)) continue;
    totals.set(t.category_id, (totals.get(t.category_id) ?? 0) + cents(t.usd_equivalent));
  }
  const total = [...totals.values()].reduce((a, b) => a + b, 0);
  const items = [...totals.entries()]
    .filter(([, amount]) => amount > 0)
    .map(([category_id, amount]) => ({ category_id, usd_equivalent: fromCents(amount), share_percent: total === 0 ? 0 : Math.round((amount / total) * 1000) / 10 }))
    .sort((a, b) => b.usd_equivalent - a.usd_equivalent || a.category_id.localeCompare(b.category_id));
  return { total_usd: fromCents(total), items };
}

/** The month's transactions a category is on (Used in month) and all time */
export function categoryUse(rows: FinanceRows, category_id: string, month: string): { used_in_month: number; used_all_time: number } {
  const own = rows.transactions.filter((t) => t.category_id === category_id);
  return { used_in_month: own.filter((t) => t.transaction_date.startsWith(month)).length, used_all_time: own.length };
}

export function categoryUsedBy(rows: FinanceRows, category_id: string): number {
  return (
    rows.transactions.filter((t) => t.category_id === category_id).length +
    rows.bills.filter((bill) => bill.category_id === category_id).length +
    rows.receipts.filter((receipt) => receipt.business_category_id === category_id).length
  );
}

export const ruleMatchCount = (rows: FinanceRows, rule_id: string, month: string) =>
  rows.transactions.filter((t) => t.rule_id === rule_id && t.transaction_date.startsWith(month)).length;

export const accountOf = (rows: FinanceRows, account_id: string): FinancialAccount | undefined => rows.accounts.find((account) => account.financial_account_id === account_id);

/** The effect of a transaction on an account's balance, in the account's currency */
export function effectOn(t: Pick<Transaction, "transaction_type" | "original_amount" | "original_currency" | "exchange_rate">, account_currency: Currency): number {
  const amount = convert(t.original_amount, t.original_currency, account_currency, t.exchange_rate);
  return t.transaction_type === "EXPENSE" ? -amount : amount;
}

export function monthEndBalance(rows: FinanceRows, account_id: string, month: string): number {
  const account = accountOf(rows, account_id);
  if (!account) return 0;
  const end = lastDayOf(month.slice(0, 7));
  const later = rows.transactions.filter((t) => t.financial_account_id === account_id && t.transaction_date > end).reduce((sum, t) => sum + effectOn(t, account.currency), 0);
  return roundHalfUp(account.current_balance - later, decimalsOf(account.currency));
}

/** What the books held at the start of the month: the balance now, less every transaction from the first day on */
export function monthStartBalance(rows: FinanceRows, account_id: string, month: string): number {
  const account = accountOf(rows, account_id);
  if (!account) return 0;
  const start = `${month.slice(0, 7)}-01`;
  const since = rows.transactions.filter((t) => t.financial_account_id === account_id && t.transaction_date >= start).reduce((sum, t) => sum + effectOn(t, account.currency), 0);
  return roundHalfUp(account.current_balance - since, decimalsOf(account.currency));
}

export type LineCounts = { to_do: number; suggested: number; unmatched: number; matched: number; discrepancy: number; excluded: number; accepted: number };

export const linesOf = (rows: FinanceRows, reconciliation_id: string): StatementLine[] => rows.statement_lines.filter((line) => line.reconciliation_id === reconciliation_id);

export function lineCounts(lines: StatementLine[]): LineCounts {
  const count = (status: StatementLine["match_status"]) => lines.filter((line) => line.match_status === status).length;
  const suggested = count("SUGGESTED");
  const unmatched = count("UNMATCHED");
  return { to_do: suggested + unmatched, suggested, unmatched, matched: count("MATCHED") + count("ACCEPTED"), discrepancy: count("DISCREPANCY"), excluded: count("EXCLUDED"), accepted: count("ACCEPTED") };
}

/** The difference a line holds: its amount against its record's (the whole amount when it has no record) */
export function lineDifference(rows: FinanceRows, line: StatementLine, account_currency: Currency): number {
  const id = line.transaction_id ?? line.suggested_transaction_id;
  const record = id ? rows.transactions.find((t) => t.transaction_id === id) : undefined;
  return roundHalfUp(line.amount - (record ? effectOn(record, account_currency) : 0), decimalsOf(account_currency));
}

export type ReconciliationTotals = {
  statement_balance: number | null;
  camfinsight_balance: number;
  difference: number | null;
  /** What the statement opened with that the books did not hold at the start of the month (null: the statement gave no opening balance) */
  opening_gap: number | null;
  /** The part of the difference no Discrepancy or Accepted line holds */
  unexplained: number | null;
  lines_total: number;
  lines_matched: number;
  counts: LineCounts;
};

export function reconciliationTotals(rows: FinanceRows, rec: Reconciliation): ReconciliationTotals {
  const account = accountOf(rows, rec.financial_account_id);
  const currency = account?.currency ?? "USD";
  const lines = linesOf(rows, rec.reconciliation_id);
  const excluded = lines.filter((line) => line.match_status === "EXCLUDED").reduce((sum, line) => sum + line.amount, 0);
  const statement = rec.statement_balance === null
    ? null
    : roundHalfUp(rec.statement_balance - excluded, decimalsOf(currency));
  const camfin = monthEndBalance(rows, rec.financial_account_id, rec.period_month);
  const signed = statement === null ? null : roundHalfUp(camfin - statement, decimalsOf(currency));
  const held = lines.filter((line) => line.match_status === "DISCREPANCY" || line.match_status === "ACCEPTED").reduce((sum, line) => sum + lineDifference(rows, line, currency), 0);
  const counts = lineCounts(lines);
  return {
    statement_balance: statement,
    camfinsight_balance: camfin,
    difference: signed === null ? null : Math.abs(signed),
    opening_gap: rec.statement_opening == null ? null : roundHalfUp(rec.statement_opening - monthStartBalance(rows, rec.financial_account_id, rec.period_month), decimalsOf(currency)),
    unexplained: signed === null ? null : Math.max(0, roundHalfUp(Math.abs(signed) - Math.abs(held), decimalsOf(currency))),
    lines_total: lines.length - counts.excluded,
    lines_matched: counts.matched,
    counts,
  };
}

export function differenceChip(rows: FinanceRows, rec: Reconciliation): "BALANCED" | "EXPLAINED" | "TO_EXPLAIN" | "UNAVAILABLE" {
  const totals = reconciliationTotals(rows, rec);
  if (totals.difference === null) return "UNAVAILABLE";
  if (totals.difference === 0) return "BALANCED";
  const accepted = linesOf(rows, rec.reconciliation_id).some((line) => line.match_status === "ACCEPTED");
  return accepted && totals.unexplained === 0 ? "EXPLAINED" : "TO_EXPLAIN";
}

export function lockedTransactionIds(rows: FinanceRows): Set<string> {
  const locked = new Set<string>();
  const signed = new Set(rows.reconciliations.filter((rec) => rec.status === "SIGNED_OFF").map((rec) => rec.reconciliation_id));
  for (const line of rows.statement_lines) if (signed.has(line.reconciliation_id) && line.transaction_id) locked.add(line.transaction_id);
  return locked;
}

/** The line that holds a transaction as MATCHED or ACCEPTED, with its reconciliation */
export function matchOf(rows: FinanceRows, transaction_id: string): { line: StatementLine; reconciliation: Reconciliation } | undefined {
  const line = rows.statement_lines.find((row) => row.transaction_id === transaction_id && (row.match_status === "MATCHED" || row.match_status === "ACCEPTED"));
  const reconciliation = line ? rows.reconciliations.find((rec) => rec.reconciliation_id === line.reconciliation_id) : undefined;
  return line && reconciliation ? { line, reconciliation } : undefined;
}

export function unmatchedAlerts(rows: FinanceRows, now = new Date().toISOString()) {
  const out: { reconciliation_id: string; financial_account_id: string; period_month: string; unmatched_count: number }[] = [];
  for (const rec of rows.reconciliations) {
    if (rec.status === "SIGNED_OFF" || rec.status === "SUBMITTED") continue;
    const stale = linesOf(rows, rec.reconciliation_id).filter((line) => line.match_status === "UNMATCHED" && line.imported_at !== null && Date.parse(now) - Date.parse(line.imported_at) > 48 * 3_600_000);
    if (stale.length > 0) out.push({ reconciliation_id: rec.reconciliation_id, financial_account_id: rec.financial_account_id, period_month: rec.period_month, unmatched_count: stale.length });
  }
  const name = (alert: { financial_account_id: string }) => accountOf(rows, alert.financial_account_id)?.account_name ?? "";
  return out.sort((a, b) => b.period_month.localeCompare(a.period_month) || name(a).localeCompare(name(b), "en", { sensitivity: "base" }));
}
