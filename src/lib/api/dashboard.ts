import "server-only";

import { api } from "./client";

export type IncomeSpendingRange = "LAST_30_DAYS" | "LAST_6_MONTHS" | "LAST_12_MONTHS" | "ALL_TIME";

export type SetupProgressData = {
  account_added: boolean;
  statement_imported: boolean;
  items_added: boolean;
  reconciliation_signed_off: boolean;
  steps_done: number;
};

export type DashboardKpisData = {
  month: string;
  revenue: number;
  revenue_change_percent: number | null;
  expenses: number;
  expenses_change_percent: number | null;
  net_profit: number;
  net_profit_change_percent: number | null;
  margin_percent: number | null;
  /** True when these are the figures of everything so far, with no comparison */
  all_time?: boolean;
};

export type DashboardChartPoint = {
  period: string;
  income: number;
  spending: number;
  net: number;
};

export type DashboardIncomeSpendingData = {
  range: string;
  points: DashboardChartPoint[];
};

export type DashboardHealthComponent = {
  name: string;
  weight: number;
  points: number;
  metric: number;
};

export type DashboardHealthScoreData = {
  score: number | null;
  band: string | null;
  components: DashboardHealthComponent[];
};

export type DashboardExpenseCategoryRow = {
  business_category_id: string | null;
  category_name: string;
  amount: number;
  percentage: number;
};

export type DashboardExpensesByCategoryData = {
  month: string;
  total: number;
  categories: DashboardExpenseCategoryRow[];
};

export type DashboardAlertRow = {
  record_id: string;
  record_type: string;
  counterparty: string;
  number: string;
  balance_due: number;
  days: number;
};

export type DashboardAlertGroup = {
  count: number;
  rows: DashboardAlertRow[];
};

export type DashboardAlertsData = {
  overdue_invoices: DashboardAlertGroup;
  overdue_bills: DashboardAlertGroup;
  upcoming_invoices: DashboardAlertGroup;
};

export type DashboardPayableReceivableCard = {
  outstanding: number;
  open_count: number;
  overdue: number;
  overdue_count: number;
  due_next7_days: number;
};

export type DashboardPayablesReceivablesData = {
  payables: DashboardPayableReceivableCard;
  receivables: DashboardPayableReceivableCard | null;
};

export type DashboardRecentTransaction = {
  transaction_id: string;
  transaction_date: string;
  description: string | null;
  counterparty_name: string | null;
  transaction_type: "INCOME" | "EXPENSE" | string;
  original_amount: number;
  original_currency: "USD" | "KHR";
  usd_equivalent: number;
  business_category_id: string | null;
  category_name: string | null;
  is_uncategorized: boolean;
  financial_account_id: string;
  account_name: string;
};

function buildQuery(params: Record<string, string | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

export const getDashboardSetupProgress = () =>
  api<SetupProgressData>("/dashboard/setup-progress");

/** `month` "all": everything so far */
export const getDashboardKpis = (month?: string | null, branchId?: string | null) =>
  api<DashboardKpisData>(`/dashboard/kpis${buildQuery(month === "all" ? { allTime: "true", branchId } : { month, branchId })}`);

/** `month` (YYYY-MM): that month, a point per day; it replaces `range` */
export const getDashboardIncomeSpending = (
  range: IncomeSpendingRange = "LAST_30_DAYS",
  branchId?: string | null,
  month?: string | null,
) => api<DashboardIncomeSpendingData>(`/dashboard/income-spending${buildQuery(month ? { month, branchId } : { range, branchId })}`);

export const getDashboardHealthScore = (branchId?: string | null) =>
  api<DashboardHealthScoreData>(`/dashboard/health-score${buildQuery({ branchId })}`);

export const getDashboardExpensesByCategory = (month?: string | null, branchId?: string | null) =>
  api<DashboardExpensesByCategoryData>(`/dashboard/expenses-by-category${buildQuery(month === "all" ? { allTime: "true", branchId } : { month, branchId })}`);

/** Same shape as expenses by category, for the chart's Income tab */
export const getDashboardIncomeByCategory = (month?: string | null, branchId?: string | null) =>
  api<DashboardExpensesByCategoryData>(`/dashboard/income-by-category${buildQuery(month === "all" ? { allTime: "true", branchId } : { month, branchId })}`);

export const getDashboardAlerts = (branchId?: string | null) =>
  api<DashboardAlertsData>(`/dashboard/alerts${buildQuery({ branchId })}`);

export const getDashboardPayablesReceivables = (branchId?: string | null) =>
  api<DashboardPayablesReceivablesData>(`/dashboard/payables-receivables${buildQuery({ branchId })}`);

export const getDashboardRecentTransactions = (branchId?: string | null) =>
  api<DashboardRecentTransaction[]>(`/dashboard/recent-transactions${buildQuery({ branchId })}`);

