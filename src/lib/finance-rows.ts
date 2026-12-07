import type { Bill, BillLine, BillPayment } from "@/lib/types/bills";
import type { Document } from "@/lib/types/documents";
import type { CategorizationRule, CategoryRequest, FinancialCategory } from "@/lib/types/financial-categories";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { Receipt } from "@/lib/types/receipts";
import type { Reconciliation, StatementLine } from "@/lib/types/reconciliations";
import type { RecordEvent } from "@/lib/types/record-events";
import type { Transaction } from "@/lib/types/transactions";
import {
  accountOf,
  balanceAfter,
  effectOn,
  paidOf,
  statusFor,
  totalsOf,
} from "@/lib/finance-figures";
import { decimalsOf, roundHalfUp, toUsd } from "@/lib/money";
import type { PaymentMethod } from "@/lib/types/bills";
import type { Currency } from "@/lib/types/financial-accounts";
import type { CategoryType, MatchType } from "@/lib/types/financial-categories";

export type FinanceRows = {
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  rules: CategorizationRule[];
  category_requests: CategoryRequest[];
  bills: Bill[];
  bill_lines: BillLine[];
  payments: BillPayment[];
  receipts: Receipt[];
  documents: Document[];
  transactions: Transaction[];
  reconciliations: Reconciliation[];
  statement_lines: StatementLine[];
  events: RecordEvent[];
  unsaved: Record<string, boolean>;
};

export const createEmptyFinanceRows = (): FinanceRows => ({
  accounts: [],
  categories: [],
  rules: [],
  category_requests: [],
  bills: [],
  bill_lines: [],
  payments: [],
  receipts: [],
  documents: [],
  transactions: [],
  reconciliations: [],
  statement_lines: [],
  events: [],
  unsaved: {},
});

export const emptyFinanceRows = (): FinanceRows => createEmptyFinanceRows();

/** Who acts, and when */
export type Ctx = { user_id: string; now: string; business_id: string; exchange_rate: number };

export const userName = (user_id: string | null | undefined): string =>
  !user_id ? "Unknown user" : user_id;

const replaceBy = <T>(list: T[], match: (row: T) => boolean, change: (row: T) => T): T[] => list.map((row) => (match(row) ? change(row) : row));

function addEvent(rows: FinanceRows, record_type: RecordEvent["record_type"], record_id: string, event_type: string, ctx: Ctx, detail: string | null = null, actor: string | null = ctx.user_id): FinanceRows {
  void record_type;
  void record_id;
  void event_type;
  void ctx;
  void detail;
  void actor;
  return rows;
}

export const eventDetail = (amount: number, currency: Currency, note?: string | null, rate?: number | null) => `${amount} ${currency}${rate ? ` @${rate}` : ""}${note ? `\n${note}` : ""}`;
export function readEventDetail(detail: string | null | undefined): { amount: number | null; currency: Currency | null; rate: number | null; note: string | null } {
  const [first = "", ...rest] = (detail ?? "").split("\n");
  const match = /^(-?[\d.]+) (USD|KHR)(?: @([\d.]+))?$/.exec(first);
  if (!match) return { amount: null, currency: null, rate: null, note: detail ?? null };
  return { amount: Number(match[1]), currency: match[2] as Currency, rate: match[3] ? Number(match[3]) : null, note: rest.length > 0 ? rest.join("\n") : null };
}

function adjustAccount(rows: FinanceRows, account_id: string, delta: number): FinanceRows {
  return {
    ...rows,
    accounts: replaceBy(rows.accounts, (a) => a.financial_account_id === account_id, (a) => ({ ...a, current_balance: roundHalfUp(a.current_balance + delta, decimalsOf(a.currency)) })),
  };
}

export type BillInput = {
  branch_id: string;
  supplier_name: string;
  bill_number: string | null;
  bill_date: string | null;
  due_date: string | null;
  category_id: string | null;
  tax_rate: number;
  currency: Currency;
  lines: { description: string; quantity: number; unit_price: number }[];
  document_id?: string | null;
  fields_extracted?: number;
  fields_corrected?: number;
};

function settleBill(rows: FinanceRows, bill_id: string, ctx: Ctx): FinanceRows {
  return {
    ...rows,
    bills: replaceBy(rows.bills, (b) => b.bill_id === bill_id, (bill) => {
      if (bill.status === "DRAFT" || bill.status === "CANCELLED") return bill;
      const paid = paidOf(bill, rows.payments);
      return { ...bill, balance_due: balanceAfter(bill.total_amount, paid, bill.currency), status: statusFor(bill.total_amount, paid, bill.currency), updated_at: ctx.now };
    }),
  };
}

export function updateBill(rows: FinanceRows, bill_id: string, input: BillInput, status: "DRAFT" | "OPEN", ctx: Ctx): FinanceRows {
  const old = rows.bills.find((b) => b.bill_id === bill_id)!;
  const totals = totalsOf(input.lines, input.tax_rate, input.currency);
  const lines = input.lines.map((line, index) => ({
    bill_line_id: `${bill_id}-line-${index + 1}`,
    bill_id,
    description: line.description,
    quantity: line.quantity,
    unit_price: line.unit_price,
    amount: roundHalfUp(line.quantity * line.unit_price, decimalsOf(input.currency)),
  }));
  let next: FinanceRows = {
    ...rows,
    bills: replaceBy(rows.bills, (b) => b.bill_id === bill_id, (bill) => ({
      ...bill,
      branch_id: input.branch_id,
      supplier_name: input.supplier_name,
      bill_number: input.bill_number,
      bill_date: input.bill_date,
      due_date: input.due_date,
      category_id: input.category_id,
      subtotal: totals.subtotal,
      tax_rate: input.tax_rate,
      tax_amount: totals.tax_amount,
      total_amount: totals.total_amount,
      balance_due: totals.total_amount,
      currency: input.currency,
      usd_equivalent: toUsd(totals.total_amount, input.currency, bill.exchange_rate),
      status: old.status === "DRAFT" ? status : old.status,
      updated_at: ctx.now,
    })),
    bill_lines: [...rows.bill_lines.filter((line) => line.bill_id !== bill_id), ...lines],
  };
  next = settleBill(next, bill_id, ctx);
  next = addEvent(next, "BILL", bill_id, old.status === "DRAFT" && status === "DRAFT" ? "SAVED_DRAFT" : "EDITED", ctx);
  if (old.status === "DRAFT" && status === "OPEN") next = addEvent(next, "BILL", bill_id, "STATUS_OPEN", ctx);
  return next;
}

export function deleteBill(rows: FinanceRows, bill_id: string): FinanceRows {
  return {
    ...rows,
    bills: rows.bills.filter((b) => b.bill_id !== bill_id),
    bill_lines: rows.bill_lines.filter((line) => line.bill_id !== bill_id),
    events: rows.events.filter((e) => !(e.record_type === "BILL" && e.record_id === bill_id)),
  };
}

export function cancelBill(rows: FinanceRows, bill_id: string, reason: string, ctx: Ctx): FinanceRows {
  const next: FinanceRows = {
    ...rows,
    bills: replaceBy(rows.bills, (b) => b.bill_id === bill_id, (bill) => ({
      ...bill,
      status: "CANCELLED",
      balance_due: 0,
      cancel_reason: reason,
      cancelled_by: ctx.user_id,
      cancelled_at: ctx.now,
      updated_at: ctx.now,
    })),
  };
  return addEvent(next, "BILL", bill_id, "BILL_CANCELLED", ctx, reason);
}

export type PaymentInput = {
  payment_date: string;
  original_amount: number;
  original_currency: Currency;
  financial_account_id: string;
  payment_method: PaymentMethod;
  reference_number: string | null;
};

export function editPayment(rows: FinanceRows, bill_id: string, payment_id: string, input: PaymentInput, ctx: Ctx): FinanceRows {
  const payment = rows.payments.find((p) => p.bill_payment_id === payment_id)!;
  const old = rows.transactions.find((t) => t.transaction_id === payment.transaction_id)!;
  const oldAccount = accountOf(rows, old.financial_account_id)!;
  let next = adjustAccount(rows, old.financial_account_id, -effectOn(old, oldAccount.currency));
  const edited = {
    ...old,
    transaction_date: input.payment_date,
    financial_account_id: input.financial_account_id,
    original_amount: input.original_amount,
    original_currency: input.original_currency,
    usd_equivalent: toUsd(input.original_amount, input.original_currency, old.exchange_rate),
    reference_number: input.reference_number,
    reconciliation_status: accountOf(next, input.financial_account_id)!.account_type === "CASH_TILL" ? null : "UNRECONCILED",
  } satisfies Transaction;
  next = adjustAccount({ ...next, transactions: replaceBy(next.transactions, (t) => t.transaction_id === old.transaction_id, () => edited) }, input.financial_account_id, effectOn(edited, accountOf(next, input.financial_account_id)!.currency));
  next = {
    ...next,
    payments: replaceBy(next.payments, (p) => p.bill_payment_id === payment_id, (p) => ({
      ...p,
      payment_date: input.payment_date,
      original_amount: input.original_amount,
      original_currency: input.original_currency,
      financial_account_id: input.financial_account_id,
      payment_method: input.payment_method,
      reference_number: input.reference_number,
      usd_equivalent: toUsd(input.original_amount, input.original_currency, p.exchange_rate),
      updated_at: ctx.now,
    })),
  };
  next = settleBill(next, bill_id, ctx);
  return addEvent(next, "BILL", bill_id, "PAYMENT_EDITED", ctx, eventDetail(input.original_amount, input.original_currency, null, payment.exchange_rate));
}

export function reversePayment(rows: FinanceRows, bill_id: string, payment_id: string, reason: string, ctx: Ctx): FinanceRows {
  const payment = rows.payments.find((p) => p.bill_payment_id === payment_id);
  if (!payment) return rows;
  const next = {
    ...rows,
    payments: replaceBy(rows.payments, (p) => p.bill_payment_id === payment_id, (p) => ({ ...p, status: "REVERSED" as const, reversal_reason: reason, reversed_by: ctx.user_id, reversed_at: ctx.now, updated_at: ctx.now })),
  };
  return settleBill(next, bill_id, ctx);
}

export function updateCategory(rows: FinanceRows, category_id: string, patch: { category_name?: string; category_type?: Exclude<CategoryType, "SYSTEM">; is_active?: boolean }): FinanceRows {
  // An omitted field keeps its value: a key set to `undefined` must not overwrite it
  const set = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  return { ...rows, categories: replaceBy(rows.categories, (c) => c.category_id === category_id, (c) => ({ ...c, ...set, category_name: patch.category_name !== undefined ? patch.category_name.trim() : c.category_name })) };
}

export function deleteCategory(rows: FinanceRows, category_id: string): FinanceRows {
  const gone = new Set(rows.rules.filter((r) => r.category_id === category_id).map((r) => r.rule_id));
  return {
    ...rows,
    categories: rows.categories.filter((c) => c.category_id !== category_id),
    rules: rows.rules.filter((r) => r.category_id !== category_id),
    transactions: rows.transactions.map((t) => (t.rule_id && gone.has(t.rule_id) ? { ...t, rule_id: null } : t)),
  };
}

export type RuleInput = { match_type: MatchType; match_text: string; category_id: string };

export function updateRule(rows: FinanceRows, rule_id: string, patch: Partial<RuleInput> & { is_active?: boolean }): FinanceRows {
  return { ...rows, rules: replaceBy(rows.rules, (r) => r.rule_id === rule_id, (r) => ({ ...r, ...patch, match_text: patch.match_text !== undefined ? patch.match_text.trim() : r.match_text })) };
}

export function deleteRule(rows: FinanceRows, rule_id: string): FinanceRows {
  return { ...rows, rules: rows.rules.filter((r) => r.rule_id !== rule_id), transactions: rows.transactions.map((t) => (t.rule_id === rule_id ? { ...t, rule_id: null } : t)) };
}

const editLine = (rows: FinanceRows, line_id: string, change: (line: StatementLine) => StatementLine): FinanceRows => {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  return {
    ...rows,
    statement_lines: replaceBy(rows.statement_lines, (l) => l.statement_line_id === line_id, change),
    unsaved: { ...rows.unsaved, [line.reconciliation_id]: true },
  };
};

const setMatched = (rows: FinanceRows, transaction_id: string, status: "MATCHED" | "UNRECONCILED"): FinanceRows => ({
  ...rows,
  transactions: replaceBy(rows.transactions, (t) => t.transaction_id === transaction_id && t.reconciliation_status !== null, (t) => ({ ...t, reconciliation_status: status })),
});

export function confirmLine(rows: FinanceRows, line_id: string): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  const id = line.suggested_transaction_id!;
  return setMatched(editLine(rows, line_id, (l) => ({ ...l, match_status: "MATCHED", transaction_id: id, suggested_transaction_id: null, suggestion_confidence: null, resolved_by: "USER" })), id, "MATCHED");
}

export const notAMatch = (rows: FinanceRows, line_id: string): FinanceRows =>
  editLine(rows, line_id, (l) => ({ ...l, match_status: "UNMATCHED", suggested_transaction_id: null, suggestion_confidence: null, resolved_by: null }));

export function matchToTransaction(rows: FinanceRows, line_id: string, transaction_id: string): FinanceRows {
  return setMatched(editLine(rows, line_id, (l) => ({ ...l, match_status: "MATCHED", transaction_id, suggested_transaction_id: null, suggestion_confidence: null, resolved_by: "USER" })), transaction_id, "MATCHED");
}

export function linkAndRecordPayment(rows: FinanceRows, line_id: string, bill_id: string, ctx: Ctx): FinanceRows {
  void bill_id;
  void ctx;
  return editLine(rows, line_id, (line) => ({ ...line, match_status: "MATCHED", transaction_id: null, suggested_transaction_id: null, resolved_by: "USER" }));
}

export type PostLineInput = { category_id: string; rule_id: string | null; add_rule: { match_type: MatchType; match_text: string } | null; branch_id: string };

export function postNewTransaction(rows: FinanceRows, line_id: string, input: PostLineInput, ctx: Ctx): FinanceRows {
  void input;
  void ctx;
  return editLine(rows, line_id, (line) => ({ ...line, match_status: "MATCHED", transaction_id: null, suggested_transaction_id: null, created_transaction: false, resolved_by: "USER" }));
}

export function categoriseAndMatch(rows: FinanceRows, line_id: string, input: Omit<PostLineInput, "branch_id"> & { branch_id: string | null }): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  const id = line.suggested_transaction_id!;
  let next: FinanceRows = {
    ...rows,
    transactions: replaceBy(rows.transactions, (t) => t.transaction_id === id, (t) => ({ ...t, category_id: input.category_id, rule_id: input.rule_id, branch_id: input.branch_id ?? t.branch_id })),
  };
  next = setMatched(editLine(next, line_id, (l) => ({ ...l, match_status: "MATCHED", transaction_id: id, suggested_transaction_id: null, resolved_by: "USER" })), id, "MATCHED");
  return next;
}

export function flagLine(rows: FinanceRows, line_id: string, note: string, ctx: Ctx): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  if (line.match_status === "DISCREPANCY") return editLine(rows, line_id, (l) => ({ ...l, flag_note: note }));
  return editLine(rows, line_id, (l) => ({ ...l, match_status: "DISCREPANCY", flag_note: note, suggested_transaction_id: l.transaction_id ?? l.suggested_transaction_id ?? null, transaction_id: null, resolved_by: "USER", flagged_by: ctx.user_id, flagged_at: ctx.now }));
}

export const excludeLine = (rows: FinanceRows, line_id: string, reason: string): FinanceRows =>
  editLine(rows, line_id, (l) => ({ ...l, match_status: "EXCLUDED", exclude_reason: reason, resolved_by: "USER" }));

export const restoreLine = (rows: FinanceRows, line_id: string): FinanceRows =>
  editLine(rows, line_id, (l) => ({ ...l, match_status: "UNMATCHED", exclude_reason: null, resolved_by: null }));

export function unmatchLine(rows: FinanceRows, line_id: string): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  const id = line.transaction_id;
  let next = editLine(rows, line_id, (l) => ({ ...l, match_status: "UNMATCHED", transaction_id: null, created_transaction: false, resolved_by: null }));
  if (!id) return next;
  const usedElsewhere =
    next.payments.some((p) => p.transaction_id === id) ||
    next.receipts.some((r) => r.transaction_id === id) ||
    next.statement_lines.some((l) => l.transaction_id === id || l.suggested_transaction_id === id);
  if (line.created_transaction && !usedElsewhere) {
    const txn = next.transactions.find((t) => t.transaction_id === id)!;
    const account = accountOf(next, txn.financial_account_id)!;
    next = adjustAccount({ ...next, transactions: next.transactions.filter((t) => t.transaction_id !== id) }, txn.financial_account_id, -effectOn(txn, account.currency));
    return next;
  }
  return setMatched(next, id, "UNRECONCILED");
}

export const rematchLine = (rows: FinanceRows, line_id: string, transaction_id: string): FinanceRows => matchToTransaction(rows, line_id, transaction_id);

export function postCorrection(rows: FinanceRows, line_id: string, input: { category_id: string; branch_id: string }, ctx: Ctx): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  const rec = rows.reconciliations.find((r) => r.reconciliation_id === line.reconciliation_id)!;
  const account = accountOf(rows, rec.financial_account_id)!;
  const original = line.suggested_transaction_id ?? line.transaction_id;
  const difference = line.amount - (original ? effectOn(rows.transactions.find((t) => t.transaction_id === original)!, account.currency) : 0);
  void input;
  void ctx;
  roundHalfUp(difference, decimalsOf(account.currency));
  return editLine(rows, line_id, (l) => ({ ...l, match_status: "MATCHED", transaction_id: original ?? null, suggested_transaction_id: null, resolved_by: "USER" }));
}

export function acceptLine(rows: FinanceRows, line_id: string, note: string, ctx: Ctx): FinanceRows {
  const line = rows.statement_lines.find((l) => l.statement_line_id === line_id)!;
  const id = line.suggested_transaction_id ?? line.transaction_id ?? null;
  const next = editLine(rows, line_id, (l) => ({ ...l, match_status: "ACCEPTED", accept_note: note, transaction_id: id, suggested_transaction_id: null, resolved_by: "USER" }));
  return addEvent(next, "RECONCILIATION", line.reconciliation_id, "LINE_ACCEPTED", ctx, note);
}

export const setLineCategory = (rows: FinanceRows, line_id: string, category_id: string): FinanceRows => editLine(rows, line_id, (l) => ({ ...l, category_id }));

export const saveDraft = (rows: FinanceRows, reconciliation_id: string): FinanceRows => ({ ...rows, unsaved: { ...rows.unsaved, [reconciliation_id]: false } });

function editReconciliation(rows: FinanceRows, id: string, change: (rec: Reconciliation) => Reconciliation): FinanceRows {
  return { ...rows, reconciliations: replaceBy(rows.reconciliations, (r) => r.reconciliation_id === id, change) };
}

export function submitReconciliation(rows: FinanceRows, id: string, ctx: Ctx): FinanceRows {
  let next = editReconciliation(rows, id, (r) => ({ ...r, status: "SUBMITTED", submitted_at: ctx.now }));
  next = { ...next, unsaved: { ...next.unsaved, [id]: false } };
  return addEvent(next, "RECONCILIATION", id, "SUBMITTED", ctx);
}

export function signOffReconciliation(rows: FinanceRows, id: string, ctx: Ctx): FinanceRows {
  const next = editReconciliation(rows, id, (r) => ({ ...r, status: "SIGNED_OFF", is_month_reconciled: true, signed_off_by: ctx.user_id, signed_off_at: ctx.now }));
  return addEvent(next, "RECONCILIATION", id, "SIGNED_OFF", ctx);
}

export function returnReconciliation(rows: FinanceRows, id: string, note: string, ctx: Ctx): FinanceRows {
  const next = editReconciliation(rows, id, (r) => ({ ...r, status: "RETURNED", return_note: note, reopen_reason: null }));
  return addEvent(next, "RECONCILIATION", id, "RETURNED", ctx, note);
}

export function reopenReconciliation(rows: FinanceRows, id: string, reason: string, ctx: Ctx): FinanceRows {
  const next = editReconciliation(rows, id, (r) => ({ ...r, status: "RETURNED", is_month_reconciled: false, reopen_reason: reason, return_note: null }));
  return addEvent(next, "RECONCILIATION", id, "REOPENED", ctx, reason);
}

export function fixAndResubmit(rows: FinanceRows, id: string, ctx: Ctx): FinanceRows {
  const next = editReconciliation(rows, id, (r) => ({ ...r, status: "DRAFT" }));
  return addEvent(next, "RECONCILIATION", id, "REOPENED_FOR_FIX", ctx);
}
