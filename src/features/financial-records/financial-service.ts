import { badgeCounts } from "@/lib/finance-figures";
import {
  adjustStatementLineDiscrepancyAction,
  clearStatementLineExceptionAction,
  createCategoryRuleAction,
  deleteCategoryRuleAction,
  excludeStatementLineAction,
  flagStatementLineExceptionAction,
  linkStatementLineToBillAction,
  matchStatementLineAction,
  postSingleStatementLineAction,
  rejectStatementLineSuggestionAction,
  restoreExcludedStatementLineAction,
  reopenReconciliationAction,
  fixReconciliationAction,
  returnReconciliationAction,
  signOffReconciliationAction,
  submitReconciliationAction,
  toggleCategoryRuleAction,
  unmatchStatementLineAction,
  updateCategoryRuleAction,
} from "@/features/banking/actions";
import {
  createFinancialCategoryAction,
  deleteFinancialCategoryAction,
  requestFinancialCategoryAction,
  toggleFinancialCategoryAction,
  updateFinancialCategoryAction,
  createBillAction,
  updateBillAction,
  deleteBillAction,
  cancelBillAction,
  recordBillPaymentAction,
  updateBillPaymentAction,
  reverseBillPaymentAction,
  createReconciliationAction,
  updateReconciliationAction,
} from "./actions";
import { deleteRule as deleteRuleRows, updateRule as updateRuleRows, type RuleInput, deleteCategory as deleteCategoryRows, updateCategory as updateCategoryRows, cancelBill as cancelBillRows, editPayment as editPaymentRows, reversePayment as reversePaymentRows, type PaymentInput, deleteBill as deleteBillRows, updateBill as updateBillRows, type Ctx, type FinanceRows } from "@/lib/finance-rows";
import { type Area, branchScope, canAccess } from "@/lib/permissions";
import type { User } from "@/lib/types/authentication";
import { userName } from "@/lib/finance-rows";
import { MAX_MONEY, convert } from "@/lib/money";
import type { Bill, BillLine, BillPayment } from "@/lib/types/bills";
import type { RecordEvent } from "@/lib/types/record-events";
import type { Reconciliation, StatementLine } from "@/lib/types/reconciliations";
import { lastDayOf, previousMonth } from "@/lib/format";
import type { Transaction } from "@/lib/types/transactions";
import type { Document } from "@/lib/types/documents";
import type { Currency, FinancialAccount } from "@/lib/types/financial-accounts";
import { balanceUsd, changePercent, expensesByCategory, isUnpaid, monthFigures, badgeCounts as badgeCountsOf, effectOn, totalsOf, differenceChip, reconciliationTotals, type ReconciliationTotals } from "@/lib/finance-figures";
import { fixAndResubmit as fixAndResubmitRows, reopenReconciliation as reopenRows, returnReconciliation as returnRows, signOffReconciliation as signOffRows, acceptLine as acceptLineRows, postCorrection as postCorrectionRows, rematchLine as rematchLineRows, submitReconciliation as submitReconciliationRows, unmatchLine as unmatchLineRows, categoriseAndMatch as categoriseAndMatchRows, postNewTransaction as postNewTransactionRows, linkAndRecordPayment as linkAndRecordRows, matchToTransaction as matchToTransactionRows, confirmLine as confirmLineRows, excludeLine as excludeLineRows, flagLine as flagLineRows, notAMatch as notAMatchRows, restoreLine as restoreLineRows, saveDraft as saveDraftRows, setLineCategory as setLineCategoryRows } from "@/lib/finance-rows";
import type { CategorizationRule, FinancialCategory, MatchType } from "@/lib/types/financial-categories";
import { LIMITS, accountFits, canPrepare, paymentIssues, sameName, type FieldErrors, type PaymentIssue } from "./rules";
import { THIS_MONTH, linesOf, ruleMatchCount, categoryUsedBy, categoryUse, TODAY, accountOf, balanceAfter, displayedStatus, lockedTransactionIds, matchOf, paidOf } from "@/lib/finance-figures";
import { FINANCE_PAGE_SIZE, paginate } from "@/lib/page-size";
import { accountsOn, byText, exportableBills, matchesBranch, queryBills, queryReconciliations, queryTransactions, type AccountOptions, type BillView, type ReconView, type TransactionView } from "./queries";

/** The authenticated user supplied by the session. */
export type Caller = {
  user: User & { user_id: string };
  now?: string;
  business_id?: string;
  exchange_rate?: number;
};

export const nowOf = (caller: Caller) => caller.now ?? new Date().toISOString();
export const ctxOf = (caller: Caller): Ctx => {
  if (!caller.business_id || caller.exchange_rate === undefined || caller.exchange_rate <= 0) throw new Error("Current business exchange settings are unavailable.");
  return { user_id: caller.user.user_id, now: nowOf(caller), business_id: caller.business_id, exchange_rate: caller.exchange_rate };
};

export type Code =
  | "OK"
  | "CREATED"
  | "VALIDATION_FAILED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "STALE_RECORD"
  | "PERIOD_LOCKED"
  | "TRANSACTION_MATCHED"
  | "INTERNAL_ERROR"
  | (string & {});

export type RemoteFinanceOutcome<T> =
  | { ok: true; data?: T; rows?: (current: FinanceRows) => FinanceRows }
  | { ok: false; status: number; code: string; message: string };

export type Answer<T = unknown> = {
  status: number;
  success: boolean;
  code: Code;
  message: string | null;
  data: T | null;
  /** `VALIDATION_FAILED`: the dictionary field → its reason */
  fields?: FieldErrors;
  timestamp: string;
  rows: FinanceRows;
  remote?: () => Promise<RemoteFinanceOutcome<T>>;
};

export const withFinanceRemote = <T,>(answer: Answer<T>, remote: () => Promise<RemoteFinanceOutcome<T>>): Answer<T> => ({
  ...answer,
  remote,
});

export const ok = <T>(rows: FinanceRows, data: T, status = 200): Answer<T> => ({
  status,
  success: true,
  code: status === 201 ? "CREATED" : "OK",
  message: null,
  data,
  timestamp: new Date().toISOString(),
  rows,
});

const remoteOnly = <T>(rows: FinanceRows, status = 200): Answer<T> => ({
  status,
  success: true,
  code: status === 201 ? "CREATED" : "OK",
  message: null,
  data: null,
  timestamp: new Date().toISOString(),
  rows,
});

export const fail = <T = never>(rows: FinanceRows, status: number, code: Code, extra: { message?: string; data?: T; fields?: FieldErrors } = {}): Answer<T> => ({
  status,
  success: false,
  code,
  message: extra.message ?? null,
  data: extra.data ?? null,
  fields: extra.fields,
  timestamp: new Date().toISOString(),
  rows,
});

export const scopeOf = (caller: Caller, wanted: string | null = null) => branchScope(caller.user, wanted);

export const forbiddenUnless = (rows: FinanceRows, caller: Caller, area: Area): Answer<never> | null => (canAccess(caller.user, area) ? null : fail(rows, 403, "FORBIDDEN"));

export function saveTrigger(rows: FinanceRows, caller: Caller): Answer<never> | null {
  void rows;
  void caller;
  return null;
}

export function getCounts(rows: FinanceRows, caller: Caller) {
  const scope = scopeOf(caller);
  return ok(rows, badgeCounts(rows, scope.branch_id, canAccess(caller.user, "reconciliation_sign_off")));
}

export function getAccounts(rows: FinanceRows, caller: Caller, options: AccountOptions = {}) {
  return ok(rows, { items: accountsOn(rows, scopeOf(caller), options) });
}

export function getSuppliers(rows: FinanceRows, caller: Caller) {
  const scope = scopeOf(caller);
  const names = [...new Set(rows.bills.filter((bill) => matchesBranch(bill.branch_id, scope.branch_id)).map((bill) => bill.supplier_name))].sort(byText);
  return ok(rows, { items: names.map((supplier_name) => ({ supplier_name })) });
}

export function getTransaction(rows: FinanceRows, caller: Caller, transaction_id: string) {
  const scope = scopeOf(caller);
  const found = rows.transactions.find((t) => t.transaction_id === transaction_id);
  if (!found || !matchesBranch(found.branch_id, scope.branch_id)) return fail(rows, 404, "NOT_FOUND");
  return ok(rows, found);
}

/** `GET /transactions` (read-only): `items`, `total`, `page`, `page_size` and the `counts` per tab, in the caller's scope; the Owner may ask for one branch */
export function listTransactions(rows: FinanceRows, caller: Caller, view: TransactionView) {
  const scope = scopeOf(caller, view.branch);
  const list = queryTransactions(rows, view, scope.branch_id);
  return ok(rows, { items: list.page.rows, total: list.page.total, page: list.page.page, page_size: list.page.page_size, counts: list.counts });
}

export function listBills(rows: FinanceRows, caller: Caller, view: BillView) {
  const scope = scopeOf(caller, view.branch);
  const list = queryBills(rows, view, scope.branch_id);
  return ok(rows, { items: list.page.rows, total: list.page.total, page: list.page.page, page_size: list.page.page_size, counts: list.counts, cards: list.cards });
}

export const BILLS_CSV_HEADER = ["Bill", "Supplier", "Category", "Bill date", "Due", "Total", "Currency", "Balance", "Status", "Branch"];

export function exportBills(rows: FinanceRows, caller: Caller, view: BillView, names: { category: (id: string | null | undefined) => string; branch: (id: string) => string }) {
  const scope = scopeOf(caller, view.branch);
  const owner = !scope.locked;
  const header = owner ? BILLS_CSV_HEADER : BILLS_CSV_HEADER.slice(0, -1);
  const data = exportableBills(rows, view, scope.branch_id).map((bill) => {
    const line: (string | number | null)[] = [
      bill.bill_number ?? "Draft bill",
      bill.supplier_name,
      names.category(bill.category_id),
      bill.bill_date ?? "",
      bill.due_date ?? "",
      bill.total_amount,
      bill.currency,
      bill.balance_due,
      displayedStatus(bill),
    ];
    if (owner) line.push(names.branch(bill.branch_id));
    return line;
  });
  return ok(rows, { filename: `bills-${TODAY}.csv`, header, rows: data });
}

export type BillBody = {
  branch_id: string;
  supplier_name: string;
  bill_number: string | null;
  bill_date: string | null;
  due_date: string | null;
  category_id: string | null;
  tax_rate: number;
  currency: Currency;
  lines: { description: string; quantity: number; unit_price: number }[];
  status: "DRAFT" | "OPEN";
  attachment?: string | null;
};

function backendBillRequest(body: BillBody) {
  const totals = totalsOf(body.lines, body.tax_rate, body.currency);
  return {
    branch_id: body.branch_id,
    supplier_name: body.supplier_name.trim(),
    bill_number: body.bill_number?.trim() || null,
    bill_date: body.bill_date,
    due_date: body.due_date,
    business_category_id: body.category_id,
    tax: totals.tax_amount,
    currency: body.currency,
    line_items: body.lines.filter((line) => line.description.trim() !== "" || line.unit_price > 0),
    confirm: body.status === "OPEN",
    attachment: body.attachment ?? null,
  };
}

const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

export function duplicateCheck(rows: FinanceRows, caller: Caller, input: { supplier_name: string; bill_number: string; total_amount: number; currency: Currency; exclude_bill_id?: string | null }) {
  const scope = scopeOf(caller);
  const found = rows.bills.find(
    (bill) =>
      matchesBranch(bill.branch_id, scope.branch_id) &&
      bill.bill_id !== input.exclude_bill_id &&
      bill.status !== "DRAFT" &&
      same(bill.supplier_name, input.supplier_name) &&
      same(bill.bill_number, input.bill_number) &&
      bill.total_amount === input.total_amount &&
      bill.currency === input.currency,
  );
  return ok(rows, { duplicate: found ?? null });
}

export function billBodyErrors(rows: FinanceRows, caller: Caller, body: BillBody): FieldErrors {
  const out: FieldErrors = {};
  if (body.supplier_name.trim() === "") out.supplier_name = "REQUIRED";
  else if (body.supplier_name.trim().length > LIMITS.supplier) out.supplier_name = "TOO_LONG";
  if (body.branch_id === "") out.branch_id = "REQUIRED";
  if ((body.bill_number ?? "").trim().length > LIMITS.billNumber) out.bill_number = "TOO_LONG";
  if (body.status === "DRAFT") return out;
  if ((body.bill_number ?? "").trim() === "") out.bill_number = "REQUIRED";
  if (!body.bill_date) out.bill_date = "REQUIRED";
  if (!body.due_date) out.due_date = "REQUIRED";
  if (!body.category_id) out.category_id = "REQUIRED";
  else {
    const category = rows.categories.find((row) => row.category_id === body.category_id);
    if (!category || !category.is_active) out.category_id = "INACTIVE";
  }
  const tooLarge = body.lines.some((line) => line.unit_price > MAX_MONEY || line.quantity * line.unit_price > MAX_MONEY);
  if (tooLarge) out.lines = "TOO_LARGE";
  else if (totalsOf(body.lines, body.tax_rate, body.currency).total_amount <= 0) out.lines = "NO_LINES";
  return out;
}

export function createBill(rows: FinanceRows, caller: Caller, input: BillBody): Answer<Bill> {
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const scope = scopeOf(caller, input.branch_id);
  const body: BillBody = { ...input, branch_id: scope.locked ? (scope.branch_id ?? "") : input.branch_id };
  const fields = billBodyErrors(rows, caller, body);
  if (Object.keys(fields).length === 0 && body.bill_date && body.due_date && body.due_date < body.bill_date) {
    return fail(rows, 400, "DUE_BEFORE_BILL", { fields: { due_date: "BEFORE_BILL_DATE" } });
  }
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  return withFinanceRemote(remoteOnly<Bill>(rows, 201), async () => {
    const res = await createBillAction(backendBillRequest(body));
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: res.data };
  });
}

export function createCategory(rows: FinanceRows, caller: Caller, input: { category_name: string; category_type: "INCOME" | "EXPENSE" }): Answer<FinancialCategory> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const name = input.category_name.trim();
  if (name === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_name: "REQUIRED" } });
  if (name.length > LIMITS.categoryName) return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_name: "TOO_LONG" } });
  if (rows.categories.some((category) => category.category_type === input.category_type && sameName(category.category_name, name))) return fail(rows, 409, "CATEGORY_NAME_TAKEN");
  return withFinanceRemote(remoteOnly<FinancialCategory>(rows, 201), async () => {
    const res = await createFinancialCategoryAction({
      category_name: name,
      category_type: input.category_type,
    });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return {
      ok: true,
      data: res.data,
      rows: (current) => ({
        ...current,
        categories: [...current.categories.filter((category) => category.category_id !== res.data.category_id), res.data],
      }),
    };
  });
}

export type ReadInput = { file_name: string; content_type: string; size_bytes: number; kind: "BILL" | "RECEIPT" };

export type ReadData = {
  document_id: string;
  extraction: NonNullable<Document["extraction"]>;
  duplicate: Bill | null;
  suggested_rule_id: string | null;
};

export function readDocument(rows: FinanceRows, _caller: Caller, _input: ReadInput): Answer<ReadData> {
  void _caller;
  void _input;
  return fail(rows, 503, "SERVICE_UNAVAILABLE", { message: "Document extraction is available through the AI service only." });
}

export const billInScope = (rows: FinanceRows, caller: Caller, bill_id: string) => {
  const scope = scopeOf(caller);
  const bill = rows.bills.find((row) => row.bill_id === bill_id);
  return bill && matchesBranch(bill.branch_id, scope.branch_id) ? bill : undefined;
};

export type PaymentView = BillPayment & {
  transaction: {
    transaction_id: string;
    reconciliation_status: Transaction["reconciliation_status"] | null;
    locked: boolean;
    matched_account: string | null;
    matched_period: string | null;
  };
};

export type BillDetail = {
  bill: Bill;
  lines: BillLine[];
  payments: PaymentView[];
  events: RecordEvent[];
  document: Document | null;
};

export function getBill(rows: FinanceRows, caller: Caller, bill_id: string): Answer<BillDetail> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const locked = lockedTransactionIds(rows);
  const payments = rows.payments
    .filter((payment) => payment.bill_id === bill_id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((payment): PaymentView => {
      const transaction = rows.transactions.find((t) => t.transaction_id === payment.transaction_id);
      const match = matchOf(rows, payment.transaction_id);
      const account = match ? rows.accounts.find((a) => a.financial_account_id === match.reconciliation.financial_account_id) : undefined;
      return {
        ...payment,
        transaction: {
          transaction_id: payment.transaction_id,
          reconciliation_status: transaction?.reconciliation_status ?? null,
          locked: locked.has(payment.transaction_id),
          matched_account: account?.account_name ?? null,
          matched_period: match?.reconciliation.period_month ?? null,
        },
      };
    });
  const events = rows.events.filter((event) => event.record_type === "BILL" && event.record_id === bill_id).slice().reverse().sort((a, b) => b.created_at.localeCompare(a.created_at));
  return ok(rows, {
    bill,
    lines: rows.bill_lines.filter((line) => line.bill_id === bill_id),
    payments,
    events,
    document: rows.documents.find((doc) => doc.document_id === bill.document_id) ?? null,
  });
}

export function getDocument(rows: FinanceRows, caller: Caller, document_id: string): Answer<Document & { file_url: string }> {
  const scope = scopeOf(caller);
  const doc = rows.documents.find((row) => row.document_id === document_id);
  const owner = doc && (rows.bills.find((bill) => bill.document_id === doc.document_id) ?? rows.receipts.find((receipt) => receipt.document_id === doc.document_id));
  if (!doc || (owner && !matchesBranch(owner.branch_id, scope.branch_id))) return fail(rows, 404, "NOT_FOUND");
  return ok(rows, { ...doc, file_url: `#${doc.storage_key}` });
}

export function updateBill(rows: FinanceRows, caller: Caller, bill_id: string, input: BillBody & { updated_at: string }): Answer<Bill> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (bill.status === "CANCELLED") return fail(rows, 409, "STALE_RECORD");
  if (input.updated_at !== bill.updated_at) return fail(rows, 409, "STALE_RECORD");
  const scope = scopeOf(caller, input.branch_id);
  const status = bill.status === "DRAFT" ? input.status : "OPEN";
  const body: BillBody = { ...input, status: bill.status === "DRAFT" ? input.status : "OPEN", branch_id: scope.locked ? (scope.branch_id ?? "") : input.branch_id };
  const fields = billBodyErrors(rows, caller, body);
  if (Object.keys(fields).length === 0 && body.bill_date && body.due_date && body.due_date < body.bill_date) return fail(rows, 400, "DUE_BEFORE_BILL", { fields: { due_date: "BEFORE_BILL_DATE" } });
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  const total = totalsOf(body.lines, body.tax_rate, body.currency).total_amount;
  const paid = paidOf(bill, rows.payments);
  if (bill.status !== "DRAFT" && total < paid) return fail(rows, 400, "TOTAL_BELOW_PAID");
  const locked = lockedTransactionIds(rows);
  if (rows.payments.some((payment) => payment.bill_id === bill_id && payment.status === "ACTIVE" && locked.has(payment.transaction_id))) return fail(rows, 409, "PERIOD_LOCKED");
  const next = updateBillRows(
    rows,
    bill_id,
    {
      branch_id: body.branch_id,
      supplier_name: body.supplier_name.trim(),
      bill_number: body.bill_number?.trim() || null,
      bill_date: body.bill_date,
      due_date: body.due_date,
      category_id: body.category_id,
      tax_rate: body.tax_rate,
      currency: body.currency,
      lines: body.lines.filter((line) => line.description.trim() !== "" || line.unit_price > 0),
    },
    status,
    ctxOf(caller),
  );
  const updatedBill = next.bills.find((row) => row.bill_id === bill_id)!;
  return withFinanceRemote(ok(next, updatedBill), async () => {
    const res = await updateBillAction(bill_id, backendBillRequest(body));
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: res.data };
  });
}

export function deleteBill(rows: FinanceRows, caller: Caller, bill_id: string): Answer<{ bill_id: string }> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (bill.status !== "DRAFT") return fail(rows, 409, "STALE_RECORD");
  return withFinanceRemote(ok(deleteBillRows(rows, bill_id), { bill_id }), async () => {
    const res = await deleteBillAction(bill_id);
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: { bill_id } };
  });
}

export type PaymentBody = PaymentInput & { updated_at: string };

export function paymentCeiling(rows: FinanceRows, bill: Bill, own: BillPayment | null): number {
  const paid = paidOf(bill, rows.payments.filter((payment) => payment.bill_payment_id !== own?.bill_payment_id));
  return balanceAfter(bill.total_amount, paid, bill.currency);
}

/** The funds an account offers a payment: its balance, plus the payment's own amount when it is edited on the same account */
export function paymentFunds(rows: FinanceRows, account_id: string, own: BillPayment | null): number {
  const account = accountOf(rows, account_id);
  if (!account) return 0;
  const back = own && own.status === "ACTIVE" && own.financial_account_id === account_id ? convert(own.original_amount, own.original_currency, account.currency, own.exchange_rate) : 0;
  return account.current_balance + back;
}

const issueResponse = (rows: FinanceRows, issue: PaymentIssue, issues: PaymentIssue[]): Answer<never> => {
  if (issue.code === "ACCOUNT_WRONG_BRANCH" || issue.code === "INSUFFICIENT_FUNDS" || issue.code === "PAYMENT_TOO_LARGE") return fail(rows, 400, issue.code);
  const fields: FieldErrors = {};
  for (const item of issues) if (!["ACCOUNT_WRONG_BRANCH", "INSUFFICIENT_FUNDS", "PAYMENT_TOO_LARGE"].includes(item.code)) fields[item.field] = item.code as FieldErrors[string];
  return fail(rows, 400, "VALIDATION_FAILED", { fields });
};

function checkPayment(rows: FinanceRows, caller: Caller, bill: Bill, body: PaymentInput, own: BillPayment | null): Answer<never> | null {
  const scope = scopeOf(caller);
  const account = accountOf(rows, body.financial_account_id) ?? null;
  const reachable = account && (!scope.locked || account.branch_id === scope.branch_id) ? account : account ? { ...account, branch_id: "__other__", is_business_wide: false } : null;
  const issues = paymentIssues({
    payment_date: body.payment_date,
    amount: String(body.original_amount),
    currency: body.original_currency,
    reference: body.reference_number ?? "",
    bill,
    ceiling: paymentCeiling(rows, bill, own),
    account: reachable,
    funds: paymentFunds(rows, body.financial_account_id, own),
    today: TODAY,
    rate: bill.exchange_rate,
  });
  return issues.length > 0 ? issueResponse(rows, issues[0], issues) : null;
}

export function recordPayment(rows: FinanceRows, caller: Caller, bill_id: string, body: PaymentBody): Answer<BillPayment> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (bill.updated_at !== body.updated_at || bill.status === "DRAFT" || bill.status === "CANCELLED" || bill.status === "PAID") return fail(rows, 409, "STALE_RECORD");
  const problem = checkPayment(rows, caller, bill, body, null);
  if (problem) return problem;
  return withFinanceRemote(remoteOnly<BillPayment>(rows, 201), async () => {
    const res = await recordBillPaymentAction(bill_id, {
      financial_account_id: body.financial_account_id,
      payment_date: body.payment_date,
      amount: body.original_amount,
      payment_method: body.payment_method,
      reference_number: body.reference_number || undefined,
    });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: res.data };
  });
}

function paymentGuard(rows: FinanceRows, bill_id: string, payment_id: string): { payment: BillPayment } | Answer<never> {
  const payment = rows.payments.find((row) => row.bill_payment_id === payment_id && row.bill_id === bill_id);
  if (!payment || payment.status !== "ACTIVE") return fail(rows, 409, "STALE_RECORD");
  if (lockedTransactionIds(rows).has(payment.transaction_id)) return fail(rows, 409, "PERIOD_LOCKED");
  if (matchOf(rows, payment.transaction_id)) return fail(rows, 409, "TRANSACTION_MATCHED");
  const transaction = rows.transactions.find((t) => t.transaction_id === payment.transaction_id);
  if (transaction?.reconciliation_status === "MATCHED") return fail(rows, 409, "TRANSACTION_MATCHED");
  return { payment };
}

export function editPayment(rows: FinanceRows, caller: Caller, bill_id: string, payment_id: string, body: PaymentBody): Answer<Bill> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const guarded = paymentGuard(rows, bill_id, payment_id);
  if (!("payment" in guarded)) return guarded;
  if (guarded.payment.updated_at !== body.updated_at) return fail(rows, 409, "STALE_RECORD");
  const problem = checkPayment(rows, caller, bill, body, guarded.payment);
  if (problem) return problem;
  const next = editPaymentRows(rows, bill_id, payment_id, body, ctxOf(caller));
  const updatedBill = next.bills.find((row) => row.bill_id === bill_id)!;
  return withFinanceRemote(ok(next, updatedBill), async () => {
    const res = await updateBillPaymentAction(payment_id, {
      financial_account_id: body.financial_account_id,
      payment_date: body.payment_date,
      amount: body.original_amount,
      payment_method: body.payment_method,
      reference_number: body.reference_number || undefined,
    });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: updatedBill };
  });
}

export function reversePayment(rows: FinanceRows, caller: Caller, bill_id: string, payment_id: string, body: { reversal_reason: string; updated_at: string }): Answer<Bill> {
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const reason = body.reversal_reason.trim();
  if (reason === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { reversal_reason: "REQUIRED" } });
  if (reason.length > LIMITS.note) return fail(rows, 400, "VALIDATION_FAILED", { fields: { reversal_reason: "TOO_LONG" } });
  const guarded = paymentGuard(rows, bill_id, payment_id);
  if (!("payment" in guarded)) return guarded;
  if (guarded.payment.updated_at !== body.updated_at) return fail(rows, 409, "STALE_RECORD");
  const next = reversePaymentRows(rows, bill_id, payment_id, reason, ctxOf(caller));
  const updatedBill = next.bills.find((row) => row.bill_id === bill_id)!;
  return withFinanceRemote(ok(next, updatedBill), async () => {
    const res = await reverseBillPaymentAction(payment_id, { reversal_reason: reason });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: updatedBill };
  });
}

export function cancelBill(rows: FinanceRows, caller: Caller, bill_id: string, body: { cancel_reason: string; updated_at: string }): Answer<Bill | BillPayment> {
  const forbidden = forbiddenUnless(rows, caller, "bill_cancel");
  if (forbidden) return forbidden;
  const bill = billInScope(rows, caller, bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (bill.updated_at !== body.updated_at || bill.status === "CANCELLED" || bill.status === "DRAFT") return fail(rows, 409, "STALE_RECORD");
  const reason = body.cancel_reason.trim();
  if (reason === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { cancel_reason: "REQUIRED" } });
  if (reason.length > LIMITS.note) return fail(rows, 400, "VALIDATION_FAILED", { fields: { cancel_reason: "TOO_LONG" } });
  const latest = rows.payments.filter((payment) => payment.bill_id === bill_id && payment.status === "ACTIVE").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  if (latest) return fail(rows, 409, "BILL_HAS_PAYMENTS", { data: latest });
  const next = cancelBillRows(rows, bill_id, reason, ctxOf(caller));
  const updatedBill = next.bills.find((row) => row.bill_id === bill_id)!;
  return withFinanceRemote(ok(next, updatedBill), async () => {
    const res = await cancelBillAction(bill_id, { cancellation_reason: reason });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: updatedBill };
  });
}

export type CategoryItem = FinancialCategory & { used_in_month: number | null; used_all_time: number | null; used_by: number | null; rule_count: number | null };
export type MonthSummary = { range_month: string; total: number; categorised: number; transfers: number; uncategorised: number };

export function listCategories(rows: FinanceRows, caller: Caller, query: { search?: string; active_only?: boolean; category_type?: FinancialCategory["category_type"] } = {}): Answer<{ items: CategoryItem[]; month_summary: MonthSummary }> {
  const needle = (query.search ?? "").trim().toLowerCase();
  const items = rows.categories
    .filter((category) => (needle === "" || category.category_name.toLowerCase().includes(needle)) && (!query.active_only || category.is_active) && (!query.category_type || category.category_type === query.category_type))
    .map((category): CategoryItem => ({
      ...category,
      ...categoryUse(rows, category.category_id, THIS_MONTH),
      used_by: categoryUsedBy(rows, category.category_id),
      rule_count: rows.rules.filter((rule) => rule.category_id === category.category_id).length,
    }));
  const month = rows.transactions.filter((t) => t.transaction_date.startsWith(THIS_MONTH));
  const categoryName = (categoryId: string | null) => rows.categories.find((category) => category.category_id === categoryId)?.category_name.toLowerCase();
  const transfers = month.filter((t) => categoryName(t.category_id) === "transfer").length;
  const uncategorised = month.filter((t) => categoryName(t.category_id) === "uncategorised").length;
  return ok(rows, { items, month_summary: { range_month: THIS_MONTH, total: month.length, categorised: month.length - transfers - uncategorised, transfers, uncategorised } });
}

export function updateCategory(rows: FinanceRows, caller: Caller, category_id: string, patch: { category_name?: string; category_type?: "INCOME" | "EXPENSE"; is_active?: boolean }): Answer<FinancialCategory> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  const category = rows.categories.find((row) => row.category_id === category_id);
  if (!category) return fail(rows, 404, "NOT_FOUND");
  if (category.is_system) return fail(rows, 403, "FORBIDDEN");
  if (patch.category_type !== undefined && patch.category_type !== category.category_type) return fail(rows, 400, "UNSUPPORTED_OPERATION", { message: "The backend supports renaming categories, but not changing their type." });
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const name = patch.category_name?.trim();
  if (patch.category_name !== undefined) {
    if (name === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_name: "REQUIRED" } });
    if ((name ?? "").length > LIMITS.categoryName) return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_name: "TOO_LONG" } });
  }
  const type = patch.category_type ?? category.category_type;
  if (patch.category_type && patch.category_type !== category.category_type && categoryUsedBy(rows, category_id) > 0) return fail(rows, 409, "CATEGORY_IN_USE");
  if (rows.categories.some((row) => row.category_id !== category_id && row.category_type === type && sameName(row.category_name, name ?? category.category_name))) return fail(rows, 409, "CATEGORY_NAME_TAKEN");
  const next = updateCategoryRows(rows, category_id, { ...patch, category_name: name });
  const updatedCat = next.categories.find((row) => row.category_id === category_id)!;
  return withFinanceRemote(ok(next, updatedCat), async () => {
    if (patch.is_active !== undefined && patch.category_name === undefined && patch.category_type === undefined) {
      const res = await toggleFinancialCategoryAction(category_id, patch.is_active);
      if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
      const existing = rows.categories.find((row) => row.category_id === category_id);
      return {
        ok: true,
        data: res.data,
        rows: (current) => ({
          ...current,
          categories: current.categories.map((row) => row.category_id === category_id ? { ...res.data, color: existing?.color ?? row.color } : row),
        }),
      };
    }
    const res = await updateFinancialCategoryAction(category_id, {
      category_name: updatedCat.category_name,
    });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    const existing = rows.categories.find((row) => row.category_id === category_id);
    return {
      ok: true,
      data: res.data,
      rows: (current) => ({
        ...current,
        categories: current.categories.map((row) => row.category_id === category_id ? { ...res.data, color: existing?.color ?? row.color } : row),
      }),
    };
  });
}

export function deleteCategory(rows: FinanceRows, caller: Caller, category_id: string): Answer<{ category_id: string }> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  const category = rows.categories.find((row) => row.category_id === category_id);
  if (!category) return fail(rows, 404, "NOT_FOUND");
  if (category.is_system) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  return withFinanceRemote(ok(deleteCategoryRows(rows, category_id), { category_id }), async () => {
    const res = await deleteFinancialCategoryAction(category_id);
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return {
      ok: true,
      data: { category_id },
      rows: (current) => ({ ...current, categories: current.categories.filter((row) => row.category_id !== category_id) }),
    };
  });
}

export type RuleItem = CategorizationRule & { matches_in_month: number; matches_all_time: number; category_name: string; created_by_name: string };

export function listRules(rows: FinanceRows, caller: Caller, query: { search?: string } = {}): Answer<{ items: RuleItem[]; total: number }> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  const needle = (query.search ?? "").trim().toLowerCase();
  const items = rows.rules
    .map((rule): RuleItem => ({
      ...rule,
      matches_in_month: ruleMatchCount(rows, rule.rule_id, THIS_MONTH),
      matches_all_time: rows.transactions.filter((t) => t.rule_id === rule.rule_id).length,
      category_name: rows.categories.find((category) => category.category_id === rule.category_id)?.category_name ?? "",
      created_by_name: userName(rule.created_by),
    }))
    .filter((rule) => needle === "" || rule.match_text.toLowerCase().includes(needle) || rule.category_name.toLowerCase().includes(needle))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return ok(rows, { items, total: rows.rules.length });
}

const ruleErrors = (rows: FinanceRows, body: Partial<RuleInput>): FieldErrors => {
  const out: FieldErrors = {};
  if (body.match_text !== undefined) {
    if (body.match_text.trim() === "") out.match_text = "REQUIRED";
    else if (body.match_text.trim().length > LIMITS.matchText) out.match_text = "TOO_LONG";
  }
  if (body.category_id !== undefined) {
    const category = rows.categories.find((row) => row.category_id === body.category_id);
    if (!category || category.is_system) out.category_id = "INACTIVE";
  }
  return out;
};

export function createRule(rows: FinanceRows, caller: Caller, body: RuleInput): Answer<CategorizationRule> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const fields = ruleErrors(rows, { ...body, match_text: body.match_text });
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  return withFinanceRemote(remoteOnly<CategorizationRule>(rows, 201), async () => {
    const res = await createCategoryRuleAction({
      match_type: body.match_type,
      match_text: body.match_text.trim(),
      business_category_id: body.category_id,
      apply_to_existing: true,
    });
    if (!res.ok) return res;
    const realId = res.data.business_category_rule_id;
    const persisted: CategorizationRule = {
      rule_id: realId,
      business_id: caller.user.business_id ?? "",
      match_type: res.data.match_type,
      match_text: res.data.match_text,
      category_id: res.data.business_category_id,
      is_active: res.data.is_active,
      created_by: res.data.created_by_user_id ?? null,
      created_at: res.data.created_at ?? "",
    };
    return {
      ok: true,
      data: persisted,
    };
  });
}

export function updateRule(rows: FinanceRows, caller: Caller, rule_id: string, body: Partial<RuleInput> & { is_active?: boolean }): Answer<CategorizationRule> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  if (!rows.rules.some((rule) => rule.rule_id === rule_id)) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const fields = ruleErrors(rows, body);
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  const next = updateRuleRows(rows, rule_id, body);
  const updatedRule = next.rules.find((rule) => rule.rule_id === rule_id)!;
  return withFinanceRemote(ok(next, updatedRule), async () => {
    if (body.is_active !== undefined && body.match_text === undefined && body.match_type === undefined && body.category_id === undefined) {
      const res = await toggleCategoryRuleAction(rule_id, body.is_active);
      if (!res.ok) return res;
      return { ok: true };
    }
    const res = await updateCategoryRuleAction(rule_id, {
      match_type: updatedRule.match_type,
      match_text: updatedRule.match_text,
      business_category_id: updatedRule.category_id,
      apply_to_existing: true,
    });
    if (!res.ok) return res;
    return { ok: true };
  });
}

export function deleteRule(rows: FinanceRows, caller: Caller, rule_id: string): Answer<{ rule_id: string }> {
  const forbidden = forbiddenUnless(rows, caller, "financial_categories");
  if (forbidden) return forbidden;
  if (!rows.rules.some((rule) => rule.rule_id === rule_id)) return fail(rows, 404, "NOT_FOUND");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  return withFinanceRemote(ok(deleteRuleRows(rows, rule_id), { rule_id }), async () => {
    const res = await deleteCategoryRuleAction(rule_id);
    if (!res.ok) return res;
    return { ok: true };
  });
}

export function createCategoryRequest(rows: FinanceRows, caller: Caller, body: { category_name: string; category_type: "INCOME" | "EXPENSE" | null; message: string | null }): Answer<{ category_name: string }> {
  if (canAccess(caller.user, "financial_categories")) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const fields: FieldErrors = {};
  if (body.category_name.trim() === "") fields.category_name = "REQUIRED";
  else if (body.category_name.trim().length > LIMITS.categoryName) fields.category_name = "TOO_LONG";
  if (!body.category_type) fields.category_type = "REQUIRED";
  if ((body.message ?? "").length > LIMITS.note) fields.message = "TOO_LONG";
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  return withFinanceRemote(remoteOnly<{ category_name: string }>(rows, 201), async () => {
    const res = await requestFinancialCategoryAction({
      category_name: body.category_name.trim(),
      category_type: body.category_type!,
      reason: body.message?.trim() || null,
    });
    if (!res.ok) return { ok: false, status: res.status, code: res.code, message: res.message };
    return { ok: true, data: { category_name: body.category_name.trim() } };
  });
}

export function listReconciliations(rows: FinanceRows, caller: Caller, view: ReconView) {
  // The Owner's Branch filter (including Business-wide) is in the view; only a Manager's scope is a branch here
  const scope = scopeOf(caller, view.branch);
  const list = queryReconciliations(rows, view, scope.locked ? scope.branch_id : null);
  return ok(rows, { items: list.page.rows, total: list.page.total, page: list.page.page, page_size: list.page.page_size, counts: list.counts, unmatched_alert: list.alerts });
}

export type StartData = { reconciliation: Reconciliation | null; lines_found: number; document_id: string | null; file_name: string | null; range: { from: string; to: string } };

export function startReconciliation(rows: FinanceRows, caller: Caller, body: { financial_account_id: string; period_month: string }): Answer<StartData> {
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  const account = accountOf(rows, body.financial_account_id);
  const scope = scopeOf(caller);
  if (!account || (scope.locked && account.branch_id !== scope.branch_id)) return fail(rows, 404, "NOT_FOUND");
  if (body.period_month.slice(0, 7) > THIS_MONTH) return fail(rows, 400, "VALIDATION_FAILED", { fields: { period_month: "FUTURE_DATE" } });
  const rec = rows.reconciliations.find((row) => row.financial_account_id === body.financial_account_id && row.period_month === body.period_month);
  const month = body.period_month.slice(0, 7);
  const range = { from: `${month}-01`, to: lastDayOf(month) };
  if (rec && (rec.status === "SUBMITTED" || rec.status === "SIGNED_OFF")) return fail(rows, 409, "RECONCILIATION_EXISTS", { data: { reconciliation: rec, lines_found: linesOf(rows, rec.reconciliation_id).length, document_id: rec.document_id ?? null, file_name: null, range } });
  const doc = rec?.document_id ? rows.documents.find((row) => row.document_id === rec.document_id) : undefined;
  return withFinanceRemote(ok(rows, { reconciliation: rec ?? null, lines_found: rec ? linesOf(rows, rec.reconciliation_id).length : 0, document_id: rec?.document_id ?? null, file_name: doc?.file_name ?? null, range }), async () => {
    if (rec || !caller.user) return { ok: true };
    const res = await createReconciliationAction({
      financial_account_id: body.financial_account_id,
      period_start: range.from,
      period_end: range.to,
    });
    if (res.ok) {
      return {
        ok: true,
        data: {
          reconciliation: res.data,
          lines_found: 0,
          document_id: null,
          file_name: null,
          range,
        },
        rows: (cur) => ({
          ...cur,
          reconciliations: [res.data, ...cur.reconciliations.filter((r) => r.reconciliation_id !== res.data.reconciliation_id)],
        }),
      };
    }
    return { ok: true };
  });
}

export type ImportBody = { financial_account_id: string; file_name: string; content_type: string; size_bytes: number };
export type ImportedMonth = { reconciliation_id: string; period_month: string; added: number };
export type ImportResult = { reconciliation_ids: string[]; left_out: { period_month: string; count: number }[]; left_out_submitted: { period_month: string; count: number }[]; skipped: number; review_lines: number };
export type ImportData = ImportResult & { document_id: string; file_name: string; months: ImportedMonth[]; review_line_ids: string[] };

export function importStatementFile(rows: FinanceRows, _caller: Caller, _body: ImportBody): Answer<ImportData> {
  void _caller;
  void _body;
  return fail(rows, 503, "SERVICE_UNAVAILABLE", { message: "Use the bank statement import service to import statements." });
}

export type LineView = { line: StatementLine; /** The record the line holds, or the AI's suggestion for it */ record: Transaction | null };
export type EarlierOpen = { period_month: string; status: Reconciliation["status"]; returned_to: string | null; returned_at: string | null; unexplained: number | null };
export type ReconciliationDetail = {
  reconciliation: Reconciliation;
  account: FinancialAccount;
  totals: ReconciliationTotals;
  chip: ReturnType<typeof differenceChip>;
  lines: LineView[];
  events: RecordEvent[];
  earlier_open: EarlierOpen | null;
  document: Document | null;
  unsaved: boolean;
};

export const reconciliationInScope = (rows: FinanceRows, caller: Caller, reconciliation_id: string) => {
  const rec = rows.reconciliations.find((row) => row.reconciliation_id === reconciliation_id);
  const account = rec ? accountOf(rows, rec.financial_account_id) : undefined;
  const scope = scopeOf(caller);
  return rec && account && (!scope.locked || account.branch_id === scope.branch_id) ? { rec, account } : null;
};

/**
 * What happened to a reconciliation. The events the app recorded itself when there are some; otherwise what the saved record still
 * knows: when its statement was imported, who submitted it and when, who signed it off and when. Newest first.
 */
function reconciliationEvents(rows: FinanceRows, rec: Reconciliation, lines: StatementLine[]) {
  const recorded = rows.events.filter((event) => event.record_type === "RECONCILIATION" && event.record_id === rec.reconciliation_id).reverse();
  if (recorded.length > 0) return recorded;
  const made: RecordEvent[] = [];
  const add = (event_type: string, created_at: string | null | undefined, actor_id: string | null | undefined, detail?: string) => {
    if (created_at) made.push({ record_event_id: `${rec.reconciliation_id}:${event_type}`, record_type: "RECONCILIATION", record_id: rec.reconciliation_id, event_type, detail: detail ?? null, actor_id: actor_id ?? null, created_at });
  };
  const imported = lines.map((line) => line.imported_at).filter((at): at is string => Boolean(at)).sort()[0];
  add("STATEMENT_IMPORTED", imported, null, `${lines.length} ${lines.length === 1 ? "line" : "lines"}`);
  add("SUBMITTED", rec.submitted_at, rec.prepared_by);
  add("SIGNED_OFF", rec.signed_off_at, rec.signed_off_by);
  return made.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function getReconciliation(rows: FinanceRows, caller: Caller, reconciliation_id: string): Answer<ReconciliationDetail> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  if (!found) return fail(rows, 404, "NOT_FOUND");
  const { rec, account } = found;
  const lines = linesOf(rows, reconciliation_id)
    .map((line) => {
      const id = line.transaction_id ?? line.suggested_transaction_id;
      return { line, record: id ? (rows.transactions.find((t) => t.transaction_id === id) ?? null) : null };
    })
    .sort((a, b) => a.line.line_date.localeCompare(b.line.line_date) || a.line.statement_line_id.localeCompare(b.line.statement_line_id, "en", { numeric: true }));
  const earlier = rows.reconciliations
    .filter((row) => row.financial_account_id === rec.financial_account_id && row.period_month < rec.period_month && row.status !== "SIGNED_OFF")
    .sort((a, b) => b.period_month.localeCompare(a.period_month))[0];
  const returned = earlier ? [...rows.events].reverse().find((event) => event.record_id === earlier.reconciliation_id && event.event_type === "RETURNED") : undefined;
  return ok(rows, {
    reconciliation: rec,
    account,
    totals: reconciliationTotals(rows, rec),
    chip: differenceChip(rows, rec),
    lines,
    events: reconciliationEvents(rows, rec, lines.map((entry) => entry.line)),
    earlier_open: earlier ? { period_month: earlier.period_month, status: earlier.status, returned_to: earlier.status === "RETURNED" ? earlier.prepared_by : null, returned_at: returned?.created_at ?? null, unexplained: reconciliationTotals(rows, earlier).unexplained } : null,
    document: rec.document_id ? (rows.documents.find((doc) => doc.document_id === rec.document_id) ?? null) : null,
    unsaved: rows.unsaved[reconciliation_id] === true,
  });
}

export function saveReconciliationDraft(rows: FinanceRows, caller: Caller, reconciliation_id: string): Answer<{ to_do: number }> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  if (!found) return fail(rows, 404, "NOT_FOUND");
  if (!canPrepare(caller.user, found.account)) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (found.rec.status !== "DRAFT") return fail(rows, 409, "STALE_RECORD");
  if (found.rec.statement_balance === null) return fail(rows, 409, "STATEMENT_BALANCE_UNAVAILABLE");
  const statementBalance = found.rec.statement_balance;
  return withFinanceRemote(ok(saveDraftRows(rows, reconciliation_id), { to_do: reconciliationTotals(rows, found.rec).counts.to_do }), async () => {
    await updateReconciliationAction(reconciliation_id, {
      statement_closing_balance: statementBalance,
    });
    return { ok: true, data: { to_do: reconciliationTotals(rows, found.rec).counts.to_do } };
  });
}

export type LineAction = "confirm" | "not-a-match" | "flag" | "exclude" | "restore" | "match" | "post" | "categorise" | "unmatch" | "rematch" | "correct" | "accept" | "category";
export type LineBody = {
  match_status: StatementLine["match_status"];
  flag_note?: string;
  exclude_reason?: string;
  transaction_id?: string;
  bill_id?: string;
  record_payment?: boolean;
  category_id?: string;
  /** The suggestion's rule: kept only while the category is the rule's */
  rule_id?: string | null;
  add_rule?: { match_type: MatchType; match_text: string } | null;
  /** Required on a business-wide account */
  branch_id?: string | null;
  accept_note?: string;
};
export type LineData = { line: StatementLine; totals: ReconciliationTotals };

export const lineRequest = (_caller: Caller, line: Pick<StatementLine, "match_status">, rest: Omit<LineBody, "match_status"> = {}): LineBody => ({ ...rest, match_status: line.match_status });

const NEEDS: Record<LineAction, StatementLine["match_status"][]> = {
  confirm: ["SUGGESTED"],
  "not-a-match": ["SUGGESTED"],
  match: ["SUGGESTED", "UNMATCHED", "DISCREPANCY"],
  post: ["UNMATCHED"],
  categorise: ["UNMATCHED"],
  flag: ["SUGGESTED", "UNMATCHED", "DISCREPANCY"],
  exclude: ["SUGGESTED", "UNMATCHED", "DISCREPANCY"],
  restore: ["EXCLUDED"],
  unmatch: ["MATCHED"],
  category: ["SUGGESTED", "UNMATCHED"],
  rematch: ["DISCREPANCY"],
  correct: ["DISCREPANCY"],
  accept: ["DISCREPANCY"],
};
const ON: Record<LineAction, Reconciliation["status"][]> = {
  confirm: ["DRAFT"], "not-a-match": ["DRAFT"], match: ["DRAFT"], post: ["DRAFT"], categorise: ["DRAFT"], flag: ["DRAFT"], exclude: ["DRAFT"], restore: ["DRAFT"], unmatch: ["DRAFT"],
  category: ["DRAFT", "RETURNED"],
  rematch: ["SUBMITTED"], correct: ["SUBMITTED"], accept: ["SUBMITTED"],
};
const OWNER_ONLY: LineAction[] = ["rematch", "correct", "accept"];

export function lineAction(rows: FinanceRows, caller: Caller, reconciliation_id: string, line_id: string, action: LineAction, body: LineBody): Answer<LineData> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  const line = rows.statement_lines.find((row) => row.statement_line_id === line_id && row.reconciliation_id === reconciliation_id);
  if (!found || !line) return fail(rows, 404, "NOT_FOUND");
  if (OWNER_ONLY.includes(action) ? !canAccess(caller.user, "reconciliation_sign_off") : !canPrepare(caller.user, found.account)) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (found.rec.status === "SIGNED_OFF") return fail(rows, 409, "PERIOD_LOCKED");
  const state = line.match_status;
  const sent = body?.match_status;
  if (!ON[action].includes(found.rec.status)) return fail(rows, 409, "STALE_RECORD");
  if (state === "EXCLUDED" && action !== "restore") return fail(rows, 409, "STALE_RECORD");
  if (sent !== undefined && sent !== state) return fail(rows, 409, "STALE_RECORD");
  if (!NEEDS[action].includes(state)) return fail(rows, 409, "STALE_RECORD");
  if ((action === "confirm" || action === "not-a-match") && !line.suggested_transaction_id) return fail(rows, 409, "STALE_RECORD");
  if (action === "categorise" && !line.suggested_transaction_id) return fail(rows, 409, "STALE_RECORD");
  if (sent === undefined) return fail(rows, 400, "VALIDATION_FAILED", { fields: { match_status: "REQUIRED" } });
  const ctx = ctxOf(caller);
  let next: FinanceRows;
  if (OWNER_ONLY.includes(action)) {
    const settled = settleDiscrepancy(rows, found.account, line, action as "rematch" | "correct" | "accept", body, ctx);
    if ("status" in settled) return settled;
    next = settled.rows;
  } else if (action === "restore") {
    next = restoreLineRows(rows, line_id);
  } else if (action === "unmatch") {
    next = unmatchLineRows(rows, line_id);
  } else if (action === "post" || action === "categorise") {
    const posted = postLine(rows, caller, found.account, line, action, body, ctx);
    if ("status" in posted) return posted;
    next = posted.rows;
  } else if (action === "match") {
    const matched = matchLine(rows, found.rec, found.account, line, body, ctx);
    if ("status" in matched) return matched;
    next = matched.rows;
  } else if (action === "confirm") {
    next = confirmLineRows(rows, line_id);
  } else if (action === "not-a-match") {
    next = notAMatchRows(rows, line_id);
  } else if (action === "category") {
    const picked = categoryPick(rows, caller, line, body);
    if ("status" in picked) return picked;
    next = picked.rows;
  } else {
    const key = action === "flag" ? "flag_note" : "exclude_reason";
    const text = (action === "flag" ? body.flag_note : body.exclude_reason)?.trim() ?? "";
    if (text === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { [key]: "REQUIRED" } });
    if (text.length > LIMITS.note) return fail(rows, 400, "VALIDATION_FAILED", { fields: { [key]: "TOO_LONG" } });
    next = action === "flag" ? flagLineRows(rows, line_id, text, ctx) : excludeLineRows(rows, line_id, text);
  }
  return withFinanceRemote(ok(next, { line: next.statement_lines.find((row) => row.statement_line_id === line_id)!, totals: reconciliationTotals(next, found.rec) }), async () => {
    switch (action) {
      case "confirm": {
        if (line.suggested_transaction_id) {
          const res = await matchStatementLineAction(line_id, line.suggested_transaction_id);
          if (!res.ok) return res;
        }
        break;
      }
      case "not-a-match": {
        const res = await rejectStatementLineSuggestionAction(line_id);
        if (!res.ok) return res;
        break;
      }
      case "restore": {
        const res = await restoreExcludedStatementLineAction(line_id);
        if (!res.ok) return res;
        break;
      }
      case "unmatch": {
        const res = await unmatchStatementLineAction(line_id);
        if (!res.ok) return res;
        break;
      }
      case "flag": {
        const res = await flagStatementLineExceptionAction(line_id, { exception_note: body.flag_note?.trim() ?? "" });
        if (!res.ok) return res;
        break;
      }
      case "exclude": {
        const res = await excludeStatementLineAction(line_id);
        if (!res.ok) return res;
        break;
      }
      case "match": {
        if (body.transaction_id) {
          const res = await matchStatementLineAction(line_id, body.transaction_id);
          if (!res.ok) return res;
        } else if (body.bill_id) {
          const res = await linkStatementLineToBillAction(line_id, body.bill_id, "BANK");
          if (!res.ok) return res;
        }
        break;
      }
      case "post":
      case "categorise": {
        const res = await postSingleStatementLineAction(line_id, {
          create_new: action === "post",
          branch_id: found.account.is_business_wide ? (body.branch_id ?? null) : (found.account.branch_id ?? null),
          business_category_id: body.category_id ?? null,
        });
        if (!res.ok) return res;
        break;
      }
      case "rematch": {
        if (body.transaction_id) {
          const res = await matchStatementLineAction(line_id, body.transaction_id);
          if (!res.ok) return res;
        }
        break;
      }
      case "correct": {
        if (body.category_id) {
          const res = await adjustStatementLineDiscrepancyAction(line_id, {
            branch_id: found.account.is_business_wide ? (body.branch_id ?? null) : (found.account.branch_id ?? null),
            business_category_id: body.category_id,
          });
          if (!res.ok) return res;
        }
        break;
      }
      case "accept": {
        const res = await clearStatementLineExceptionAction(line_id);
        if (!res.ok) return res;
        break;
      }
    }
    return { ok: true };
  });
}

function categoryPick(rows: FinanceRows, caller: Caller, line: StatementLine, body: LineBody): { rows: FinanceRows } | Answer<never> {
  const category = rows.categories.find((row) => row.category_id === body.category_id);
  const type = line.amount >= 0 ? "INCOME" : "EXPENSE";
  if (!category || category.is_system || category.category_type !== type) return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_id: "REQUIRED" } });
  if (!category.is_active) return fail(rows, 400, "VALIDATION_FAILED", { fields: { category_id: "INACTIVE" } });
  return { rows: setLineCategoryRows(rows, line.statement_line_id, category.category_id) };
}

export type Candidate =
  | { kind: "TRANSACTION"; transaction: Transaction; matched_line: StatementLine | null; matched_period: string | null }
  | { kind: "BILL"; bill: Bill; /** The bill's unmatched payment from this account for this amount; when present, link it instead of recording another payment. */ payment: BillPayment | null; /** What the line pays, in the bill's currency, at the business rate */ line_in_bill: number };

const digitsOf = (value: string) => value.replace(/[,\s]/g, "");

const lineInBill = (line: StatementLine, account: FinancialAccount, bill: Bill) => convert(Math.abs(line.amount), account.currency, bill.currency, bill.exchange_rate);

export function lineCandidates(rows: FinanceRows, caller: Caller, reconciliation_id: string, line_id: string, query: { search?: string } = {}): Answer<{ items: Candidate[] }> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  const line = rows.statement_lines.find((row) => row.statement_line_id === line_id && row.reconciliation_id === reconciliation_id);
  if (!found || !line) return fail(rows, 404, "NOT_FOUND");
  const { account } = found;
  const needle = (query.search ?? "").trim().toLowerCase();
  const wanted = needle !== "" && Number.isFinite(Number(digitsOf(needle))) ? Math.abs(Number(digitsOf(needle))) : null;
  const near = (amounts: number[], texts: (string | null | undefined)[]) => needle === "" || (wanted !== null && amounts.some((amount) => Math.abs(Math.abs(amount) - wanted) < 0.005)) || texts.some((text) => (text ?? "").toLowerCase().includes(needle));
  const items: Candidate[] = [];
  for (const transaction of rows.transactions) {
    if (transaction.financial_account_id !== account.financial_account_id || transaction.source === "REVERSAL" || rows.transactions.some((t) => t.reverses_transaction_id === transaction.transaction_id)) continue;
    const holder = rows.statement_lines.find((row) => row.transaction_id === transaction.transaction_id && row.statement_line_id !== line_id && (row.match_status === "MATCHED" || row.match_status === "ACCEPTED"));
    if (!near([effectOn(transaction, account.currency)], [transaction.description, transaction.reference_number])) continue;
    const period = holder ? rows.reconciliations.find((rec) => rec.reconciliation_id === holder.reconciliation_id)?.period_month ?? null : null;
    items.push({ kind: "TRANSACTION", transaction, matched_line: holder ?? null, matched_period: period });
  }
  if (line.amount < 0) {
    for (const bill of rows.bills) {
      if ((bill.status !== "OPEN" && bill.status !== "PARTIALLY_PAID" && bill.status !== "PAID") || !accountFits(account, bill.branch_id)) continue;
      const taken = new Set(rows.statement_lines.filter((row) => row.transaction_id).map((row) => row.transaction_id));
      const payment = rows.payments.find((p) => p.bill_id === bill.bill_id && p.status === "ACTIVE" && p.financial_account_id === account.financial_account_id && !taken.has(p.transaction_id) && convert(p.original_amount, p.original_currency, account.currency, p.exchange_rate) === Math.abs(line.amount)) ?? null;
      const owes = (bill.status === "OPEN" || bill.status === "PARTIALLY_PAID") && bill.balance_due > 0;
      if (!payment && !owes) continue;
      if (!near([bill.balance_due, convert(bill.balance_due, bill.currency, account.currency, bill.exchange_rate)], [bill.bill_number, bill.supplier_name])) continue;
      items.push({ kind: "BILL", bill, payment, line_in_bill: lineInBill(line, account, bill) });
    }
  }
  const closeness = (item: Candidate) => {
    const amount = item.kind === "TRANSACTION" ? effectOn(item.transaction, account.currency) : item.payment ? -Math.abs(line.amount) : -convert(item.bill.balance_due, item.bill.currency, account.currency, item.bill.exchange_rate);
    return Math.abs(amount - line.amount);
  };
  items.sort((a, b) => closeness(a) - closeness(b));
  return ok(rows, { items: items.slice(0, 20) });
}

/** The `match` action: a record, or a bill with `record_payment` true (Link and record payment) or false (Link to payment) */
function matchLine(rows: FinanceRows, rec: Reconciliation, account: FinancialAccount, line: StatementLine, body: LineBody, ctx: Ctx): { rows: FinanceRows } | Answer<never> {
  if (body.transaction_id) {
    const transaction = rows.transactions.find((t) => t.transaction_id === body.transaction_id && t.financial_account_id === account.financial_account_id);
    if (!transaction) return fail(rows, 404, "NOT_FOUND");
    const holder = rows.statement_lines.find((row) => row.transaction_id === transaction.transaction_id && row.statement_line_id !== line.statement_line_id && (row.match_status === "MATCHED" || row.match_status === "ACCEPTED"));
    if (holder) return fail(rows, 409, "RECORD_ALREADY_MATCHED", { data: holder as never });
    return { rows: matchToTransactionRows(rows, line.statement_line_id, transaction.transaction_id) };
  }
  const bill = rows.bills.find((row) => row.bill_id === body.bill_id);
  if (!bill) return fail(rows, 404, "NOT_FOUND");
  if (line.amount >= 0) return fail(rows, 400, "VALIDATION_FAILED", { fields: { bill_id: "NOT_POSITIVE" } });
  if (!accountFits(account, bill.branch_id)) return fail(rows, 400, "ACCOUNT_WRONG_BRANCH");
  if (body.record_payment) {
    if (bill.balance_due <= 0 || (bill.status !== "OPEN" && bill.status !== "PARTIALLY_PAID")) return fail(rows, 409, "STALE_RECORD");
    if (lineInBill(line, account, bill) > bill.balance_due) return fail(rows, 400, "LINE_ABOVE_BALANCE");
    return { rows: linkAndRecordRows(rows, line.statement_line_id, bill.bill_id, ctx) };
  }
  const taken = new Set(rows.statement_lines.filter((row) => row.transaction_id).map((row) => row.transaction_id));
  const payment = rows.payments.find((p) => p.bill_id === bill.bill_id && p.status === "ACTIVE" && p.financial_account_id === account.financial_account_id && !taken.has(p.transaction_id) && convert(p.original_amount, p.original_currency, account.currency, p.exchange_rate) === Math.abs(line.amount));
  if (!payment) return fail(rows, 409, "STALE_RECORD");
  return { rows: matchToTransactionRows(rows, line.statement_line_id, payment.transaction_id) };
}

function postLine(rows: FinanceRows, caller: Caller, account: FinancialAccount, line: StatementLine, action: "post" | "categorise", body: LineBody, ctx: Ctx): { rows: FinanceRows } | Answer<never> {
  const fields: FieldErrors = {};
  const category = rows.categories.find((row) => row.category_id === body.category_id);
  if (!category) fields.category_id = "REQUIRED";
  else if (category.is_system) fields.category_id = "REQUIRED";
  else if (!category.is_active) fields.category_id = "INACTIVE";
  const branch_id = account.is_business_wide ? (body.branch_id ?? null) : account.branch_id;
  if (!branch_id) fields.branch_id = "REQUIRED";
  const text = body.add_rule?.match_text.trim() ?? "";
  if (body.add_rule) {
    if (text === "") fields.match_text = "REQUIRED";
    else if (text.length > LIMITS.matchText) fields.match_text = "TOO_LONG";
  }
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  const rule = body.rule_id ? rows.rules.find((row) => row.rule_id === body.rule_id) : undefined;
  const rule_id = rule && rule.is_active && rule.category_id === category!.category_id ? rule.rule_id : null;
  const input = { category_id: category!.category_id, rule_id, add_rule: body.add_rule ? { match_type: body.add_rule.match_type, match_text: text } : null, branch_id: branch_id! };
    return { rows: action === "post" ? postNewTransactionRows(rows, line.statement_line_id, input, ctx) : categoriseAndMatchRows(rows, line.statement_line_id, input) };
}

export function submitReconciliation(rows: FinanceRows, caller: Caller, reconciliation_id: string): Answer<{ reconciliation: Reconciliation }> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  if (!found) return fail(rows, 404, "NOT_FOUND");
  if (!canPrepare(caller.user, found.account)) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (found.rec.status !== "DRAFT") return fail(rows, 409, "STALE_RECORD");
  const totals = reconciliationTotals(rows, found.rec);
  if (totals.counts.to_do > 0) return fail(rows, 409, "LINES_UNRESOLVED", { data: { to_do: totals.counts.to_do } as never });
  if (totals.unexplained === null) return fail(rows, 409, "STATEMENT_BALANCE_UNAVAILABLE");
  if (totals.unexplained > 0) return fail(rows, 409, "DIFFERENCE_UNEXPLAINED", { data: { unexplained: totals.unexplained } as never });
  const next = submitReconciliationRows(rows, reconciliation_id, ctxOf(caller));
  return withFinanceRemote(ok(next, { reconciliation: next.reconciliations.find((rec) => rec.reconciliation_id === reconciliation_id)! }), async () => {
    const res = await submitReconciliationAction(reconciliation_id);
    if (!res.ok) return res;
    return { ok: true };
  });
}

function settleDiscrepancy(rows: FinanceRows, account: FinancialAccount, line: StatementLine, action: "rematch" | "correct" | "accept", body: LineBody, ctx: Ctx): { rows: FinanceRows } | Answer<never> {
  if (action === "rematch") {
    const transaction = rows.transactions.find((t) => t.transaction_id === body.transaction_id && t.financial_account_id === account.financial_account_id);
    if (!transaction) return fail(rows, 404, "NOT_FOUND");
    const holder = rows.statement_lines.find((row) => row.transaction_id === transaction.transaction_id && row.statement_line_id !== line.statement_line_id && (row.match_status === "MATCHED" || row.match_status === "ACCEPTED"));
    if (holder) return fail(rows, 409, "RECORD_ALREADY_MATCHED", { data: holder as never });
    return { rows: rematchLineRows(rows, line.statement_line_id, transaction.transaction_id) };
  }
  if (action === "accept") {
    const note = body.accept_note?.trim() ?? "";
    if (note === "") return fail(rows, 400, "VALIDATION_FAILED", { fields: { accept_note: "REQUIRED" } });
    if (note.length > LIMITS.note) return fail(rows, 400, "VALIDATION_FAILED", { fields: { accept_note: "TOO_LONG" } });
    return { rows: acceptLineRows(rows, line.statement_line_id, note, ctx) };
  }
  const fields: FieldErrors = {};
  const category = rows.categories.find((row) => row.category_id === body.category_id);
  if (!category || category.is_system) fields.category_id = "REQUIRED";
  else if (!category.is_active) fields.category_id = "INACTIVE";
  const branch_id = account.is_business_wide ? (body.branch_id ?? null) : account.branch_id;
  if (!branch_id) fields.branch_id = "REQUIRED";
  if (Object.keys(fields).length > 0) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  return { rows: postCorrectionRows(rows, line.statement_line_id, { category_id: category!.category_id, branch_id: branch_id! }, ctx) };
}

function decide(rows: FinanceRows, caller: Caller, reconciliation_id: string, from: Reconciliation["status"]): { rec: Reconciliation; account: FinancialAccount } | Answer<never> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  if (!found) return fail(rows, 404, "NOT_FOUND");
  if (!canAccess(caller.user, "reconciliation_sign_off")) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (found.rec.status !== from) return fail(rows, 409, "STALE_RECORD");
  return found;
}

const reconciliationOf = (rows: FinanceRows, id: string) => rows.reconciliations.find((rec) => rec.reconciliation_id === id)!;

export function signOffReconciliation(rows: FinanceRows, caller: Caller, reconciliation_id: string): Answer<{ reconciliation: Reconciliation }> {
  const decided = decide(rows, caller, reconciliation_id, "SUBMITTED");
  if ("status" in decided) return decided;
  if (reconciliationTotals(rows, decided.rec).counts.discrepancy > 0) return fail(rows, 409, "LINES_UNRESOLVED");
  const next = signOffRows(rows, reconciliation_id, ctxOf(caller));
  return withFinanceRemote(ok(next, { reconciliation: reconciliationOf(next, reconciliation_id) }), async () => {
    const res = await signOffReconciliationAction(reconciliation_id);
    if (!res.ok) return res;
    return { ok: true };
  });
}

const noteErrors = (key: string, value: string | undefined): FieldErrors | null => {
  const text = value?.trim() ?? "";
  if (text === "") return { [key]: "REQUIRED" };
  if (text.length > LIMITS.note) return { [key]: "TOO_LONG" };
  return null;
};

export function returnReconciliationToPreparer(rows: FinanceRows, caller: Caller, reconciliation_id: string, body: { return_note: string }): Answer<{ reconciliation: Reconciliation }> {
  const decided = decide(rows, caller, reconciliation_id, "SUBMITTED");
  if ("status" in decided) return decided;
  const fields = noteErrors("return_note", body.return_note);
  if (fields) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  const next = returnRows(rows, reconciliation_id, body.return_note, ctxOf(caller));
  return withFinanceRemote(ok(next, { reconciliation: reconciliationOf(next, reconciliation_id) }), async () => {
    const res = await returnReconciliationAction(reconciliation_id, body.return_note);
    if (!res.ok) return res;
    return { ok: true };
  });
}

export function reopenSignedOff(rows: FinanceRows, caller: Caller, reconciliation_id: string, body: { reopen_reason: string }): Answer<{ reconciliation: Reconciliation }> {
  const decided = decide(rows, caller, reconciliation_id, "SIGNED_OFF");
  if ("status" in decided) return decided;
  const fields = noteErrors("reopen_reason", body.reopen_reason);
  if (fields) return fail(rows, 400, "VALIDATION_FAILED", { fields });
  const next = reopenRows(rows, reconciliation_id, body.reopen_reason, ctxOf(caller));
  return withFinanceRemote(ok(next, { reconciliation: reconciliationOf(next, reconciliation_id) }), async () => {
    const res = await reopenReconciliationAction(reconciliation_id, body.reopen_reason);
    if (!res.ok) return res;
    return { ok: true };
  });
}

export function fixAndResubmit(rows: FinanceRows, caller: Caller, reconciliation_id: string): Answer<{ reconciliation: Reconciliation }> {
  const found = reconciliationInScope(rows, caller, reconciliation_id);
  if (!found) return fail(rows, 404, "NOT_FOUND");
  if (!canPrepare(caller.user, found.account)) return fail(rows, 403, "FORBIDDEN");
  const triggered = saveTrigger(rows, caller);
  if (triggered) return triggered;
  if (found.rec.status !== "RETURNED") return fail(rows, 409, "STALE_RECORD");
  const next = fixAndResubmitRows(rows, reconciliation_id, ctxOf(caller));
  return withFinanceRemote(ok(next, { reconciliation: reconciliationOf(next, reconciliation_id) }), async () => {
    const res = await fixReconciliationAction(reconciliation_id);
    if (!res.ok) return res;
    return { ok: true };
  });
}

export type OverviewPart = "cards" | "categories" | "sign_off" | "bills_due" | "transactions";
export type OverviewCards = {
  month: string;
  revenue: { usd_equivalent: number; change_percent: number | null };
  expenses: { usd_equivalent: number; change_percent: number | null };
  unpaid: { usd_equivalent: number; open_count: number; overdue_usd_equivalent: number };
  awaiting_sign_off: { count: number };
};
export type OverviewData = {
  cards: OverviewCards;
  categories: ReturnType<typeof expensesByCategory>;
  sign_off: { items: Reconciliation[] };
  bills_due: { items: Bill[] };
  transactions: { items: Transaction[] };
};

export function getOverview<P extends OverviewPart>(rows: FinanceRows, caller: Caller, part: P): Answer<OverviewData[P]> {
  const denied = forbiddenUnless(rows, caller, "financial_overview");
  if (denied) return denied;
  const month = THIS_MONTH;
  let data: OverviewData[OverviewPart];
  if (part === "cards") {
    const now = monthFigures(rows, null, month);
    const before = monthFigures(rows, null, previousMonth(month));
    const unpaid = rows.bills.filter(isUnpaid);
    data = {
      month,
      revenue: { usd_equivalent: now.revenue, change_percent: changePercent(now.revenue, before.revenue) },
      expenses: { usd_equivalent: now.expenses, change_percent: changePercent(now.expenses, before.expenses) },
      unpaid: {
        usd_equivalent: unpaid.reduce((sum, bill) => sum + balanceUsd(bill), 0),
        open_count: unpaid.length,
        overdue_usd_equivalent: unpaid.filter((bill) => displayedStatus(bill) === "OVERDUE").reduce((sum, bill) => sum + balanceUsd(bill), 0),
      },
      awaiting_sign_off: { count: badgeCountsOf(rows, null, true).reconciliations },
    };
  } else if (part === "categories") {
    data = expensesByCategory(rows, null, month);
  } else if (part === "sign_off") {
    data = { items: rows.reconciliations.filter((rec) => rec.status === "SUBMITTED").sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? "")) };
  } else if (part === "bills_due") {
    const order = (bill: Bill) => (displayedStatus(bill) === "OVERDUE" ? 0 : 1);
    data = { items: rows.bills.filter(isUnpaid).sort((a, b) => order(a) - order(b) || (a.due_date ?? "").localeCompare(b.due_date ?? "") || a.bill_id.localeCompare(b.bill_id, "en", { numeric: true })).slice(0, 5) };
  } else {
    data = { items: recentTransactions(rows).slice(0, 5) };
  }
  return ok(rows, data as OverviewData[P]);
}

/** Newest first: by date, then by when it was recorded, then by id */
export const recentTransactions = (rows: FinanceRows): Transaction[] =>
  [...rows.transactions].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at) || b.transaction_id.localeCompare(a.transaction_id, "en", { numeric: true }));

export function listMonthTransactions(rows: FinanceRows, caller: Caller, query: { month?: string; page?: string | null; page_size?: string | null } = {}): Answer<{ month: string; items: Transaction[]; total: number; page: number; page_size: number }> {
  const denied = forbiddenUnless(rows, caller, "financial_overview");
  if (denied) return denied;
  const month = query.month ?? THIS_MONTH;
  const list = paginate(recentTransactions(rows).filter((t) => t.transaction_date.startsWith(month)), query.page ?? null, query.page_size ?? null, FINANCE_PAGE_SIZE);
  return ok(rows, { month, items: list.rows, total: list.total, page: list.page, page_size: list.page_size });
}
