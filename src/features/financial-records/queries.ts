import type { FinanceRows } from "@/lib/finance-rows";
import { THIS_MONTH, TODAY, accountOf, billCards, displayedStatus, reconciliationTotals, unmatchedAlerts, type BillCards, type ReconciliationTotals } from "@/lib/finance-figures";
import { FINANCE_PAGE_SIZE, RECONCILIATION_PAGE_SIZE, paginate, type Page } from "@/lib/page-size";
import type { Bill } from "@/lib/types/bills";
import type { Reconciliation } from "@/lib/types/reconciliations";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { Transaction } from "@/lib/types/transactions";

export type Params = { get(name: string): string | null };


// Code-unit order of the lowercased text, so the server render and the browser agree
export const byText = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

export function newestFirst<T>(rows: T[], time: (row: T) => string): T[] {
  return [...rows].reverse().sort((a, b) => time(b).localeCompare(time(a)));
}


export const matchesBranch = (row_branch: string | null | undefined, scopeBranch: string | null) => scopeBranch === null || row_branch === scopeBranch;

/** The text a search matches against: trimmed and in lower case */
export const needleOf = (q: string) => q.trim().toLowerCase();

export type AccountOptions = {
  /** The Owner: that branch's accounts plus the business-wide ones */
  for_branch_id?: string | null;
  /** Bank and wallet only (reconciliation) */
  reconcilable?: boolean;
  include_inactive?: boolean;
};

export function accountsOn(rows: FinanceRows, scope: { locked: boolean; branch_id: string | null }, options: AccountOptions = {}): FinancialAccount[] {
  return rows.accounts
    .filter((account) => {
      if (!options.include_inactive && !account.is_active) return false;
      if (options.reconcilable && account.account_type === "CASH_TILL") return false;
      if (scope.locked) return account.branch_id === scope.branch_id;
      if (options.for_branch_id) return account.is_business_wide || account.branch_id === options.for_branch_id;
      return true;
    })
    .sort((a, b) => byText(a.account_name, b.account_name) || byText(a.currency, b.currency));
}

export type BillTab = "all" | "draft" | "open" | "partially_paid" | "overdue" | "paid" | "cancelled";
export const BILL_TABS: readonly BillTab[] = ["all", "draft", "open", "partially_paid", "overdue", "paid", "cancelled"];
const billTab = (value: string | null): BillTab => BILL_TABS.find((tab) => tab === value) ?? "all";

export type BillView = {
  q: string;
  tab: BillTab;
  supplier: string | null;
  branch: string | null;
  from: string | null;
  to: string | null;
  sort: "newest" | "oldest";
  page: string | null;
  page_size: string | null;
};

export function billView(params: Params): BillView {
  return {
    q: params.get("q") ?? "",
    tab: billTab(params.get("status")),
    supplier: params.get("supplier") || null,
    branch: params.get("branch") || null,
    from: params.get("from") || null,
    to: params.get("to") || null,
    sort: params.get("sort") === "oldest" ? "oldest" : "newest",
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export const tabOfBill = (bill: Bill, today = TODAY): Exclude<BillTab, "all"> => displayedStatus(bill, today).toLowerCase() as Exclude<BillTab, "all">;

/** The date a row sorts on: the bill date, or the day a Draft with none was saved */
export const sortDateOf = (bill: Bill) => bill.bill_date ?? bill.created_at.slice(0, 10);

function matchesBillFilters(bill: Bill, view: BillView): boolean {
  const needle = needleOf(view.q);
  if (needle !== "" && !(bill.bill_number ?? "").toLowerCase().includes(needle) && !bill.supplier_name.toLowerCase().includes(needle)) return false;
  if (view.supplier !== null && bill.supplier_name !== view.supplier) return false;
  if (view.from !== null && (bill.bill_date === null || bill.bill_date === undefined || bill.bill_date < view.from)) return false;
  if (view.to !== null && (bill.bill_date === null || bill.bill_date === undefined || bill.bill_date > view.to)) return false;
  return true;
}

export type BillCounts = Record<BillTab, number>;

export type BillList = { page: Page<Bill>; counts: BillCounts; cards: BillCards };

export function queryBills(rows: FinanceRows, view: BillView, scopeBranch: string | null, today = TODAY): BillList {
  const scoped = rows.bills.filter((bill) => matchesBranch(bill.branch_id, scopeBranch)).filter((bill) => matchesBillFilters(bill, view));
  const counts: BillCounts = { all: scoped.length, draft: 0, open: 0, partially_paid: 0, overdue: 0, paid: 0, cancelled: 0 };
  for (const bill of scoped) counts[tabOfBill(bill, today)] += 1;
  const inTab = view.tab === "all" ? scoped : scoped.filter((bill) => tabOfBill(bill, today) === view.tab);
  const ordered = newestFirst(inTab, sortDateOf);
  const sorted = view.sort === "oldest" ? [...ordered].reverse() : ordered;
  return { page: paginate(sorted, view.page, view.page_size, FINANCE_PAGE_SIZE), counts, cards: billCards(rows, scopeBranch, today) };
}

export function exportableBills(rows: FinanceRows, view: BillView, scopeBranch: string | null, today = TODAY): Bill[] {
  return queryBills(rows, { ...view, page: "1", page_size: "100000" }, scopeBranch, today).page.rows;
}

export type ReceiptTab = "all" | "needs_review" | "possible_duplicate" | "posted";
export const RECEIPT_TABS: readonly ReceiptTab[] = ["all", "needs_review", "possible_duplicate", "posted"];
const receiptTab = (value: string | null): ReceiptTab => RECEIPT_TABS.find((tab) => tab === value) ?? "all";

export type ReceiptView = {
  q: string;
  tab: ReceiptTab;
  category: string | null;
  account: string | null;
  branch: string | null;
  from: string | null;
  to: string | null;
  page: string | null;
  page_size: string | null;
};

export function receiptView(params: Params): ReceiptView {
  return {
    q: params.get("q") ?? "",
    tab: receiptTab(params.get("status")),
    category: params.get("category") || null,
    account: params.get("account") || null,
    branch: params.get("branch") || null,
    from: params.get("from") || null,
    to: params.get("to") || null,
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type ReconTab = "all" | "draft" | "submitted" | "returned" | "signed_off";
export const RECON_TABS: readonly ReconTab[] = ["all", "draft", "submitted", "returned", "signed_off"];
const reconTab = (value: string | null): ReconTab => RECON_TABS.find((tab) => tab === value) ?? "all";
export type ReconPeriod = "last_3_months" | "last_6_months" | "last_12_months" | "all";
export const RECON_PERIODS: readonly ReconPeriod[] = ["last_3_months", "last_6_months", "last_12_months", "all"];

export type ReconView = { q: string; tab: ReconTab; account: string | null; branch: string | null; period: ReconPeriod; page: string | null; page_size: string | null };

export function reconView(params: Params): ReconView {
  const period = params.get("period");
  return {
    q: params.get("q") ?? "",
    tab: reconTab(params.get("status")),
    account: params.get("account") || null,
    branch: params.get("branch") || null,
    period: RECON_PERIODS.find((p) => p === period) ?? "last_3_months",
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export function periodStart(period: ReconPeriod, month = THIS_MONTH): string | null {
  if (period === "all") return null;
  const back = period === "last_3_months" ? 2 : period === "last_6_months" ? 5 : 11;
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) - back;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}-01`;
}

const reconTabOf = (rec: Reconciliation): Exclude<ReconTab, "all"> => rec.status.toLowerCase() as Exclude<ReconTab, "all">;

export type ReconRow = { reconciliation: Reconciliation; totals: ReconciliationTotals };
export type ReconCounts = Record<ReconTab, number>;
export type ReconList = { page: Page<ReconRow>; counts: ReconCounts; alerts: ReturnType<typeof unmatchedAlerts> };

export function queryReconciliations(rows: FinanceRows, view: ReconView, scopeBranch: string | null): ReconList {
  const start = periodStart(view.period);
  const needle = needleOf(view.q);
  const scoped = rows.reconciliations.filter((rec) => {
    const account = accountOf(rows, rec.financial_account_id);
    if (!account) return false;
    if (scopeBranch !== null && account.branch_id !== scopeBranch) return false;
    if (scopeBranch === null && view.branch !== null) {
      if (view.branch === "business_wide" ? !account.is_business_wide : account.branch_id !== view.branch) return false;
    }
    if (view.account !== null && rec.financial_account_id !== view.account) return false;
    if (needle !== "" && !account.account_name.toLowerCase().includes(needle)) return false;
    if (start !== null && rec.period_month < start) return false;
    return true;
  });
  const counts: ReconCounts = { all: scoped.length, draft: 0, submitted: 0, returned: 0, signed_off: 0 };
  for (const rec of scoped) counts[reconTabOf(rec)] += 1;
  const inTab = view.tab === "all" ? scoped : scoped.filter((rec) => reconTabOf(rec) === view.tab);
  const ordered = [...inTab].sort((a, b) => b.period_month.localeCompare(a.period_month) || a.reconciliation_id.localeCompare(b.reconciliation_id, "en", { numeric: true }));
  const paged = paginate(ordered, view.page, view.page_size, RECONCILIATION_PAGE_SIZE);
  const visible = new Set(scoped.map((rec) => rec.reconciliation_id));
  return {
    page: { ...paged, rows: paged.rows.map((reconciliation) => ({ reconciliation, totals: reconciliationTotals(rows, reconciliation) })) },
    counts,
    alerts: unmatchedAlerts(rows).filter((alert) => visible.has(alert.reconciliation_id)),
  };
}

// ---- Transactions (the read-only list; no spec ID) ------------------------------------------------------------------

export type TransactionTab = "all" | "in" | "out";
export const TRANSACTION_TABS: readonly TransactionTab[] = ["all", "in", "out"];
const transactionTab = (value: string | null): TransactionTab => TRANSACTION_TABS.find((tab) => tab === value) ?? "all";

export type TransactionView = {
  q: string;
  tab: TransactionTab;
  category: string | null;
  account: string | null;
  branch: string | null;
  from: string | null;
  to: string | null;
  page: string | null;
  page_size: string | null;
};

export function transactionView(params: Params): TransactionView {
  return {
    q: params.get("q") ?? "",
    tab: transactionTab(params.get("status")),
    category: params.get("category") || null,
    account: params.get("account") || null,
    branch: params.get("branch") || null,
    from: params.get("from") || null,
    to: params.get("to") || null,
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

/** What a transaction does to its account: + for money in, − for money out, in the transaction's own currency (a reversal's negated amounts flip it) */
export const signedAmount = (t: Pick<Transaction, "transaction_type" | "original_amount" | "direction">) =>
  t.transaction_type === "EXPENSE" || (t.transaction_type === "TRANSFER" && t.direction === "OUT") ? -t.original_amount : t.original_amount;

/** The tab a transaction belongs to: money in or money out */
const tabOfTransaction = (t: Transaction): Exclude<TransactionTab, "all"> => (signedAmount(t) >= 0 ? "in" : "out");

/** Newest first: by date, then by when it was recorded, then by id (the Overview's order) */
const byNewest = (a: Transaction, b: Transaction) =>
  b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at) || b.transaction_id.localeCompare(a.transaction_id, "en", { numeric: true });

/** Search on the description, the reference or the amount; Category, Account and Date range on the transaction date; not the tab */
function matchesTransactionFilters(t: Transaction, view: TransactionView): boolean {
  const needle = needleOf(view.q);
  if (needle !== "") {
    const amount = Math.abs(t.original_amount);
    if (!(t.description ?? "").toLowerCase().includes(needle) && !(t.reference_number ?? "").toLowerCase().includes(needle) && !amount.toString().includes(needle) && !amount.toFixed(2).includes(needle)) return false;
  }
  if (view.category !== null && t.category_id !== view.category) return false;
  if (view.account !== null && t.financial_account_id !== view.account) return false;
  if (view.from !== null && t.transaction_date < view.from) return false;
  if (view.to !== null && t.transaction_date > view.to) return false;
  return true;
}

export type TransactionCounts = Record<TransactionTab, number>;
export type TransactionList = { page: Page<Transaction>; counts: TransactionCounts };

/** `GET /transactions`: scope first, then the filters, the counts per tab (they follow every filter but the tab), the tab, newest first, 8 a page */
export function queryTransactions(rows: FinanceRows, view: TransactionView, scopeBranch: string | null): TransactionList {
  const scoped = rows.transactions.filter((t) => matchesBranch(t.branch_id, scopeBranch)).filter((t) => matchesTransactionFilters(t, view));
  const counts: TransactionCounts = { all: scoped.length, in: 0, out: 0 };
  for (const t of scoped) counts[tabOfTransaction(t)] += 1;
  const inTab = view.tab === "all" ? scoped : scoped.filter((t) => tabOfTransaction(t) === view.tab);
  return { page: paginate([...inTab].sort(byNewest), view.page, view.page_size, FINANCE_PAGE_SIZE), counts };
}
