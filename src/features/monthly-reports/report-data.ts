import type { ReportResponse, ReportRowItem } from "@/lib/api/monthly-reports";
import {
  ALL_SCOPE,
  type CashMonth,
  type CashPosition,
  type Figures,
  type OpenItems,
  type PriorMonth,
  type ReportDailyPoint,
  type ReportMonth,
  type ScopeKey,
  type TopItem,
} from "./types";

const createMonthFiguresMap = (): Record<ReportMonth, Figures> => ({} as Record<ReportMonth, Figures>);

const monthFiguresStore: Record<string, Record<ReportMonth, Figures>> = {
  [ALL_SCOPE]: createMonthFiguresMap(),
};

export const monthFigures: Record<ScopeKey, Record<ReportMonth, Figures>> = new Proxy(monthFiguresStore, {
  get(target, prop: string) {
    if (!(prop in target)) {
      target[prop] = createMonthFiguresMap();
    }
    return target[prop];
  },
});

export const figuresForMonth = (scope: ScopeKey, month: PriorMonth): Figures | null => {
  return Object.prototype.hasOwnProperty.call(monthFiguresStore[scope] ?? {}, month) ? monthFigures[scope][month] : null;
};

export const generatedAt: Record<ReportMonth, string | null> = {};

const createCashMap = (): Record<CashMonth, CashPosition> => ({} as Record<CashMonth, CashPosition>);

const cashStore: Record<string, Record<CashMonth, CashPosition>> = {
  [ALL_SCOPE]: createCashMap(),
};

export const cashPosition: Record<ScopeKey, Record<CashMonth, CashPosition>> = new Proxy(cashStore, {
  get(target, prop: string) {
    if (!(prop in target)) {
      target[prop] = createCashMap();
    }
    return target[prop];
  },
});

const createOpenMap = (): Record<CashMonth, OpenItems> => ({} as Record<CashMonth, OpenItems>);

const openStore: Record<string, Record<CashMonth, OpenItems>> = {
  [ALL_SCOPE]: createOpenMap(),
};

export const openItems: Record<ScopeKey, Record<CashMonth, OpenItems>> = new Proxy(openStore, {
  get(target, prop: string) {
    if (!(prop in target)) {
      target[prop] = createOpenMap();
    }
    return target[prop];
  },
});

const branchNamesStore: Record<string, string> = {};
const liveMissingItemsStore: Record<string, string[]> = {};
const liveTopItemsStore: Record<string, TopItem[]> = {};
const liveDailyPointsStore: Record<string, ReportDailyPoint[]> = {};
const liveExpenseCategoriesStore: Record<string, { name: string; amount: number }[] | null> = {};
/** Each branch's revenue in a month, from the all-branches report (`chart_data.revenue_by_branch`) */
const liveBranchRevenueStore: Record<string, Record<string, number>> = {};

/** A branch's revenue for the month: its own report's figure, or the all-branches report's share; null when unknown */
export function branchRevenueFor(month: ReportMonth, branchId: string): number | null {
  return liveBranchRevenueStore[month]?.[branchId] ?? null;
}

export function syncLiveBranches(branches: { branch_id: string; branch_name: string }[]) {
  for (const branch of branches) {
    branchNamesStore[branch.branch_id] = branch.branch_name;
  }
}

export const lastDayShort = (month: ReportMonth) => {
  const day = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${day} ${new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}`;
};
export const scopeName = (scope: ScopeKey) => (scope === ALL_SCOPE ? "All branches" : branchNamesStore[scope] ?? scope);
export const lastDayLong = (month: ReportMonth) => {
  const day = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return `${day} ${new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}`;
};

export const OPEN_ITEM_BRANCH = "";
export const hasOpenItem = (month: ReportMonth) => (liveMissingItemsStore[`${month}|${ALL_SCOPE}`]?.length ?? 0) > 0;

export function dailyFor(scope: ScopeKey, month: ReportMonth): ReportDailyPoint[] {
  const key = `${month}|${scope}`;
  return liveDailyPointsStore[key] ?? [];
}

export const TOP_ITEM_NAMES: readonly string[] = [];

export function topItemsFor(scope: ScopeKey, month: ReportMonth): TopItem[] {
  return liveTopItemsStore[`${month}|${scope}`] ?? [];
}

export function expenseCategoriesFor(scope: ScopeKey, month: ReportMonth) {
  return liveExpenseCategoriesStore[`${month}|${scope}`] ?? null;
}

export function normalizeReportMonth(raw: string): ReportMonth | null {
  const prefix = raw.slice(0, 7);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(prefix) ? prefix : null;
}

export function syncLiveReportRow(row: ReportRowItem) {
  const month = normalizeReportMonth(row.report_month);
  if (!month) return;
  const scope: ScopeKey = row.branch_id ?? ALL_SCOPE;
  monthFigures[scope][month] = {
    revenue: row.total_revenue,
    expenses: row.total_expenses,
    net_profit: row.net_profit,
  };
  generatedAt[month] = row.generated_at;
}

export function syncLiveReportDetail(detail: ReportResponse) {
  const month = normalizeReportMonth(detail.report_month);
  if (!month) return;
  const scope: ScopeKey = detail.branch_id ?? ALL_SCOPE;
  const key = `${month}|${scope}`;

  const revenue = detail.total_revenue;
  const expenses = detail.total_expenses;
  const netProfit = detail.net_profit;

  monthFigures[scope][month] = {
    revenue,
    expenses,
    net_profit: netProfit,
  };

  cashPosition[scope][month as CashMonth] = {
    opening: detail.opening_cash,
    inflows: detail.cash_inflows,
    outflows: detail.cash_outflows,
    closing: detail.closing_cash,
  };

  openItems[scope][month as CashMonth] = {
    receivables: detail.receivables_outstanding,
    receivables_overdue: detail.receivables_overdue,
    payables: detail.payables_outstanding,
    payables_overdue: detail.payables_overdue,
  };

  const chartData = detail.chart_data ?? {};
  const categories = chartData.expenses_by_category ?? (chartData as Record<string, unknown>).expense_by_category;
  if (Array.isArray(categories)) {
    liveExpenseCategoriesStore[key] = (categories as unknown[]).flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const item = value as Record<string, unknown>;
      if (typeof item.category_name !== "string" || typeof item.amount !== "number") return [];
      return [{ name: item.category_name, amount: item.amount }];
    });
  } else {
    liveExpenseCategoriesStore[key] = null;
  }

  const topItems = chartData.top_selling_items ?? (chartData as Record<string, unknown>).top_items;
  if (Array.isArray(topItems)) {
    liveTopItemsStore[key] = (topItems as unknown[]).flatMap((value, idx) => {
      if (!value || typeof value !== "object") return [];
      const item = value as Record<string, unknown>;
      const name = item.item_name ?? item.name;
      const sales = Number(item.total_sales ?? item.revenue ?? item.sales);
      if (typeof name !== "string" || !Number.isFinite(sales)) return [];
      return [{ rank: idx + 1, item: name, sales, share: revenue > 0 ? Math.round((sales / revenue) * 1000) / 10 : 0 }];
    });
  }

  const byBranch = (chartData as Record<string, unknown>).revenue_by_branch;
  if (scope === ALL_SCOPE && Array.isArray(byBranch)) {
    liveBranchRevenueStore[month] = Object.fromEntries(
      byBranch.flatMap((value) => {
        const row = (value ?? {}) as Record<string, unknown>;
        const amount = Number(row.revenue);
        return typeof row.branch_id === "string" && Number.isFinite(amount) ? [[row.branch_id, amount]] : [];
      }),
    );
  }

  // finance-service sends the month's daily cash in and out (`daily_cash_flow`: date, inflow, outflow)
  const dailyFlow = (chartData as Record<string, unknown>).daily_cash_flow;
  if (!Array.isArray(chartData.daily_points) && Array.isArray(dailyFlow)) {
    liveDailyPointsStore[key] = dailyFlow.flatMap((value) => {
      const point = (value ?? {}) as Record<string, unknown>;
      const day = Number(String(point.date ?? "").slice(8, 10));
      const inflow = Number(point.inflow);
      const outflow = Number(point.outflow);
      return day > 0 && Number.isFinite(inflow) && Number.isFinite(outflow) ? [{ day, revenue: inflow, expenses: outflow }] : [];
    });
  }

  if (Array.isArray(chartData.daily_points)) {
    liveDailyPointsStore[key] = chartData.daily_points.flatMap((value) => {
      if (!value || typeof value !== "object") return [];
      const point = value as Record<string, unknown>;
      if (typeof point.day !== "number" || typeof point.revenue !== "number" || typeof point.expenses !== "number") return [];
      return [{ day: point.day, revenue: point.revenue, expenses: point.expenses }];
    });
  }

  const missing = Array.isArray(detail.missing_items) ? detail.missing_items.map(String) : [];
  liveMissingItemsStore[key] = missing;
  generatedAt[month] = detail.generated_at ?? generatedAt[month];
}
