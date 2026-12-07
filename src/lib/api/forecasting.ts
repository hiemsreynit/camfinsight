import "server-only";

import { api } from "./client";
import { fetchRemainingPages } from "./paging";

export type HistoricalDataPoint = {
  date: string;
  amount: number;
};

export type RevenueForecastRequest = {
  historical_data: HistoricalDataPoint[];
  horizon_days?: number;
  branch_id?: string | null;
  currency?: "USD" | "KHR";
  confidence_levels?: number[];
};

export type ForecastInterval = {
  date: string;
  mean: number;
  p10: number;
  p50: number;
  p90: number;
  quantiles?: Record<string, number>;
  holiday?: string | null;
};

export type ForecastSummaryDto = {
  total_p10: number;
  total_p50: number;
  total_p90: number;
  projected_growth_rate: number | null;
};

export type BacktestMetrics = {
  folds: number;
  window_days: number;
  wape_pct: number;
  baseline_wape_pct: number;
  accuracy_pct: number;
  interval_coverage_pct: number;
  beats_baseline: boolean;
};

export type ForecastReliability = {
  level: "HIGH" | "MEDIUM" | "LOW";
  reasons: string[];
  backtest: BacktestMetrics | null;
};

export type RevenueForecastResponse = {
  business_id: string;
  branch_id: string | null;
  currency: "USD" | "KHR";
  engine: string;
  horizon_days: number;
  history_days: number;
  imputed_days: number;
  forecast: ForecastInterval[];
  summary: ForecastSummaryDto;
  reliability: ForecastReliability;
};

export type NewBranchScenario = {
  start_in_days?: number;
  expected_monthly_revenue: number;
  monthly_fixed_costs: number;
  setup_cost?: number;
  ramp_up_days?: number;
};

export type SupplierPriceRiseScenario = {
  pct: number;
  start_in_days?: number;
};

export type SalesDropScenario = {
  pct: number;
  start_in_days?: number;
  duration_days?: number | null;
};

export type WhatIfScenarios = {
  new_branch?: NewBranchScenario | null;
  supplier_price_rise?: SupplierPriceRiseScenario | null;
  sales_drop?: SalesDropScenario | null;
};

export type WhatIfScenarioRequest = {
  historical_data: HistoricalDataPoint[];
  horizon_days?: number;
  branch_id?: string | null;
  currency?: "USD" | "KHR";
  opening_cash: number;
  monthly_operating_expenses: number;
  cost_of_goods_pct?: number;
  safety_buffer?: number;
  exchange_rate?: number;
  output_currency?: "USD" | "KHR" | null;
  scenario_name?: string;
  scenarios: WhatIfScenarios;
};

export type WhatIfBand = {
  total_revenue: number;
  total_expenses: number;
  net_cash_flow: number;
  closing_cash: number;
  lowest_cash: number;
  lowest_cash_date: string;
  breaches_safety_buffer: boolean;
  buffer_breach_date?: string | null;
};

export type CaseResult = {
  p10: WhatIfBand;
  p50: WhatIfBand;
  p90: WhatIfBand;
};

export type WhatIfLineDelta = {
  revenue: number;
  expenses: number;
  closing_cash: number;
};

export type CaseDelta = {
  p10: WhatIfLineDelta;
  p50: WhatIfLineDelta;
  p90: WhatIfLineDelta;
};

export type WhatIfDailyPoint = {
  date: string;
  baseline_cash_p50: number;
  scenario_cash_p10: number;
  scenario_cash_p50: number;
  scenario_cash_p90: number;
  /** Day-by-day revenue and expenses (P50); missing from an ai-service older than the target budgets */
  baseline_revenue_p50?: number;
  scenario_revenue_p50?: number;
  baseline_expenses_p50?: number;
  scenario_expenses_p50?: number;
};

export type WhatIfScenarioResponse = {
  business_id: string;
  branch_id?: string | null;
  scenario_name: string;
  engine: string;
  currency: "USD" | "KHR";
  exchange_rate: number;
  horizon_days: number;
  safety_buffer: number;
  baseline: CaseResult;
  scenario: CaseResult;
  delta: CaseDelta;
  breaches_safety_buffer: boolean;
  warnings: string[];
  daily: WhatIfDailyPoint[];
  reliability: ForecastReliability;
};

export type CategoryResponseDto = {
  business_category_id: string;
  category_name: string;
  category_type: "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED";
  is_active: boolean;
  is_system?: boolean;
};

export type TransactionResponseDto = {
  transaction_id: string;
  transaction_date: string;
  transaction_type: "INCOME" | "EXPENSE";
  original_amount: number;
  original_currency: "USD" | "KHR";
  usd_equivalent: number;
  status: "DRAFT" | "POSTED";
  business_category_id?: string | null;
  category_name?: string | null;
  category_type?: "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED" | null;
  /** Set on both legs of a transfer between the business's own accounts */
  transfer_group_id?: string | null;
  branch_id?: string | null;
};

/**
 * True for a leg of a transfer between the business's own accounts (a till's cash deposited to the bank): money that
 * moved, not money earned or spent, so it is no revenue and no expense.
 */
export const isTransfer = (tx: Pick<TransactionResponseDto, "transfer_group_id" | "category_type">) =>
  Boolean(tx.transfer_group_id) || tx.category_type === "TRANSFER";

export type PageResponseDto<T> = {
  content: T[];
  page?: number;
  size?: number;
  total_elements?: number;
  total_pages?: number;
};

/** Forecast daily revenue (POST /api/v1/ai/forecast/revenue) */
export const forecastRevenue = (body: RevenueForecastRequest) =>
  api<RevenueForecastResponse>("/ai/forecast/revenue", { method: "POST", body });

/** Simulate a what-if scenario on cash (POST /api/v1/ai/forecast/what-if) */
export const simulateWhatIfScenario = (body: WhatIfScenarioRequest) =>
  api<WhatIfScenarioResponse>("/ai/forecast/what-if", { method: "POST", body });

/** Fetch business categories for scenario splits and overrides */
export const listForecastCategories = () =>
  api<CategoryResponseDto[]>("/financial-records/categories");

/** finance-service caps a page at 100 rows (`PageParamsInterceptor`, Fix List #42) */
export const TRANSACTION_PAGE_MAX = 100;
/** At most this many pages (10,000 transactions) are read for one history */
const HISTORY_PAGES_MAX = 50;

/** One page of posted transactions. finance-service answers `{ items, page, size, total_elements, total_pages }`;
    the rows are returned as `content` for the callers here. */
export const listPostedTransactions = async (params: { from?: string; to?: string; branchId?: string; page?: number; size?: number } = {}): Promise<PageResponseDto<TransactionResponseDto>> => {
  const size = Math.min(Math.max(params.size ?? TRANSACTION_PAGE_MAX, 1), TRANSACTION_PAGE_MAX);
  const search = new URLSearchParams({ status: "POSTED", page: String(params.page ?? 0), size: String(size) });
  if (params.from) search.set("from", params.from);
  if (params.to) search.set("to", params.to);
  if (params.branchId) search.set("branchId", params.branchId);
  const res = await api<{ items?: TransactionResponseDto[]; content?: TransactionResponseDto[]; page?: number; size?: number; total_elements?: number; total_pages?: number }>(
    `/bank-statements/transactions?${search.toString()}`,
  );
  const rows = Array.isArray(res?.items) ? res.items : Array.isArray(res?.content) ? res.content : null;
  if (!rows) throw new Error("The transaction API returned an invalid page.");
  return { content: rows, page: res.page, size: res.size ?? size, total_elements: res.total_elements, total_pages: res.total_pages };
};

/** Every posted transaction in the range, page by page, for a forecast's history */
export async function listAllPostedTransactions(params: { from?: string; to?: string; branchId?: string } = {}): Promise<TransactionResponseDto[]> {
  const first = await listPostedTransactions({ ...params, page: 0, size: TRANSACTION_PAGE_MAX });
  const rows: TransactionResponseDto[] = [...first.content];
  if (typeof first.total_pages === "number") {
    // The page count is known: read the rest a few at a time
    const rest = await fetchRemainingPages(Math.min(first.total_pages, HISTORY_PAGES_MAX), (page) =>
      listPostedTransactions({ ...params, page, size: TRANSACTION_PAGE_MAX }),
    );
    for (const res of rest) rows.push(...res.content);
    return rows;
  }
  if (first.content.length < TRANSACTION_PAGE_MAX) return rows;
  for (let page = 1; page < HISTORY_PAGES_MAX; page++) {
    const res = await listPostedTransactions({ ...params, page, size: TRANSACTION_PAGE_MAX });
    rows.push(...res.content);
    if (res.content.length < TRANSACTION_PAGE_MAX) break;
  }
  return rows;
}

/* ─── Target budgets (spec 2.11): What-if scenarios saved as the plan, in identity-service ───────────── */

export type TargetBudgetDto<P = Record<string, unknown>> = {
  target_budget_id: string;
  name: string;
  /** Null = all branches */
  branch_id: string | null;
  period_start: string;
  period_end: string;
  plan: P;
  created_by_user_id: string | null;
  created_at: string;
};

export type SaveTargetBudgetBody<P = Record<string, unknown>> = {
  name: string;
  branch_id: string | null;
  period_start: string;
  period_end: string;
  plan: P;
};

const BUDGETS = "/businesses/me/target-budgets";

export const listTargetBudgets = () => api<TargetBudgetDto[]>(BUDGETS);

export const getTargetBudget = (id: string) => api<TargetBudgetDto>(`${BUDGETS}/${encodeURIComponent(id)}`);

export const saveTargetBudget = (body: SaveTargetBudgetBody) => api<TargetBudgetDto>(BUDGETS, { method: "POST", body });

export const deleteTargetBudget = (id: string) => api<null>(`${BUDGETS}/${encodeURIComponent(id)}`, { method: "DELETE" });
