/**
 * Target budgets (spec 2.11): a What-if result saved as the plan, and the plan compared with what is recorded.
 * No React and no server calls, so it is unit-tested in e2e/forecasting/logic.spec.ts.
 */
import type { CaseResult, WhatIfBand, WhatIfDailyPoint, WhatIfScenarios } from "@/lib/api/forecasting";
import { addDays, round2, type Movement } from "./forecast-math";

/** One day of the plan, P50: with the scenario ("budget") and the AI forecast it started from ("forecast") */
export type PlanDay = {
  date: string;
  revenue: number;
  expenses: number;
  cash: number;
  forecast_revenue: number;
  forecast_expenses: number;
  forecast_cash: number;
};

export type BudgetPlan = {
  version: 1;
  currency: "USD";
  horizon_days: number;
  scenario_name: string;
  /** What the scenario assumed, to show it back */
  scenarios: WhatIfScenarios;
  /** The scenario's totals for each line, and the forecast's expected line */
  totals: { scenario: CaseResult; forecast: WhatIfBand };
  daily: PlanDay[];
};

/** The plan to save from a What-if result. Days without revenue and expenses (an older ai-service) get the
 * period totals spread evenly, so the budget can still be compared day by day. */
export function planFrom(input: { name: string; horizon: number; scenarios: WhatIfScenarios; daily: WhatIfDailyPoint[]; scenario: CaseResult; baseline: CaseResult }): BudgetPlan {
  const days = input.daily.length || 1;
  const hasDaily = input.daily.some((d) => (d.scenario_revenue_p50 ?? 0) !== 0 || (d.scenario_expenses_p50 ?? 0) !== 0);
  const even = (total: number) => round2(total / days);
  return {
    version: 1,
    currency: "USD",
    horizon_days: input.horizon,
    scenario_name: input.name,
    scenarios: input.scenarios,
    totals: { scenario: input.scenario, forecast: input.baseline.p50 },
    daily: input.daily.map((d) => ({
      date: d.date,
      revenue: hasDaily ? round2(d.scenario_revenue_p50 ?? 0) : even(input.scenario.p50.total_revenue),
      expenses: hasDaily ? round2(d.scenario_expenses_p50 ?? 0) : even(input.scenario.p50.total_expenses),
      cash: round2(d.scenario_cash_p50),
      forecast_revenue: hasDaily ? round2(d.baseline_revenue_p50 ?? 0) : even(input.baseline.p50.total_revenue),
      forecast_expenses: hasDaily ? round2(d.baseline_expenses_p50 ?? 0) : even(input.baseline.p50.total_expenses),
      forecast_cash: round2(d.baseline_cash_p50),
    })),
  };
}

/** Recorded revenue and expenses per day for the budget's scope and period (USD) */
export type ActualDay = { date: string; revenue: number; expenses: number };

export function actualDays(movements: Movement[], from: string, to: string, branch_id: string | null): ActualDay[] {
  const byDay = new Map<string, ActualDay>();
  for (let day = from; day <= to; day = addDays(day, 1)) byDay.set(day, { date: day, revenue: 0, expenses: 0 });
  for (const m of movements) {
    const row = byDay.get(m.date);
    if (!row || (branch_id !== null && m.branch_id !== branch_id)) continue;
    if (m.type === "INCOME") row.revenue = round2(row.revenue + m.amount);
    else row.expenses = round2(row.expenses + m.amount);
  }
  return [...byDay.values()];
}

/** Running totals from the start of the period: the chart's three lines */
export type CumulativePoint = {
  date: string;
  budget_revenue: number;
  forecast_revenue: number;
  /** Null after the last recorded day: the actual line stops there */
  actual_revenue: number | null;
  budget_expenses: number;
  forecast_expenses: number;
  actual_expenses: number | null;
};

export type VsBudget = { actual: number; budget: number; /** actual − budget */ gap: number; /** gap as % of budget; null with no budget */ pct: number | null };

export type BudgetComparison = {
  /** Days of the period with recorded figures so far (0 before it starts) */
  elapsed: number;
  total: number;
  /** The last day counted as recorded (yesterday, or the end of the period); null before the period starts */
  through: string | null;
  revenue: VsBudget;
  expenses: VsBudget;
  /** The whole period's budget */
  full: { revenue: number; expenses: number; closing_cash: number };
  points: CumulativePoint[];
  /** A week still under way compares only its recorded days (`so_far`), never part of a week with all of it */
  weeks: { from: string; to: string; so_far: boolean; budget_revenue: number; actual_revenue: number | null; budget_expenses: number; actual_expenses: number | null }[];
};

const vs = (actual: number, budget: number): VsBudget => ({
  actual: round2(actual),
  budget: round2(budget),
  gap: round2(actual - budget),
  pct: budget ? Math.round(((actual - budget) / Math.abs(budget)) * 1000) / 10 : null,
});

/**
 * The plan against what is recorded. Today is not counted yet (its sales are still coming in): the comparison
 * runs to yesterday, or to the end of the period once it is over.
 */
export function compareWithActuals(plan: BudgetPlan, actual: ActualDay[], today: string): BudgetComparison {
  const days = plan.daily;
  const end = days.at(-1)?.date ?? today;
  const lastRecorded = addDays(today, -1) < end ? addDays(today, -1) : end;
  const recorded = new Map(actual.map((a) => [a.date, a]));
  let budgetRevenue = 0, forecastRevenue = 0, actualRevenue = 0, budgetExpenses = 0, forecastExpenses = 0, actualExpenses = 0;
  let toDateBudgetRevenue = 0, toDateBudgetExpenses = 0, elapsed = 0;
  const points: CumulativePoint[] = days.map((d) => {
    budgetRevenue += d.revenue;
    forecastRevenue += d.forecast_revenue;
    budgetExpenses += d.expenses;
    forecastExpenses += d.forecast_expenses;
    const counted = d.date <= lastRecorded;
    if (counted) {
      const a = recorded.get(d.date);
      actualRevenue += a?.revenue ?? 0;
      actualExpenses += a?.expenses ?? 0;
      toDateBudgetRevenue = budgetRevenue;
      toDateBudgetExpenses = budgetExpenses;
      elapsed += 1;
    }
    return {
      date: d.date,
      budget_revenue: round2(budgetRevenue),
      forecast_revenue: round2(forecastRevenue),
      actual_revenue: counted ? round2(actualRevenue) : null,
      budget_expenses: round2(budgetExpenses),
      forecast_expenses: round2(forecastExpenses),
      actual_expenses: counted ? round2(actualExpenses) : null,
    };
  });
  const weeks: BudgetComparison["weeks"] = [];
  for (let i = 0; i < days.length; i += 7) {
    const week = days.slice(i, i + 7);
    const counted = week.filter((d) => d.date <= lastRecorded);
    const sum = (rows: { revenue: number; expenses: number }[], key: "revenue" | "expenses") => round2(rows.reduce((t, r) => t + r[key], 0));
    const actualWeek = counted.map((d) => recorded.get(d.date) ?? { date: d.date, revenue: 0, expenses: 0 });
    const soFar = counted.length > 0 && counted.length < week.length;
    const budgeted = soFar ? counted : week;
    weeks.push({
      from: week[0].date,
      to: week.at(-1)!.date,
      so_far: soFar,
      budget_revenue: sum(budgeted, "revenue"),
      actual_revenue: counted.length ? sum(actualWeek, "revenue") : null,
      budget_expenses: sum(budgeted, "expenses"),
      actual_expenses: counted.length ? sum(actualWeek, "expenses") : null,
    });
  }
  return {
    elapsed,
    total: days.length,
    through: elapsed ? (lastRecorded < end ? lastRecorded : end) : null,
    revenue: vs(actualRevenue, toDateBudgetRevenue),
    expenses: vs(actualExpenses, toDateBudgetExpenses),
    full: { revenue: round2(budgetRevenue), expenses: round2(budgetExpenses), closing_cash: round2(days.at(-1)?.cash ?? 0) },
    points,
    weeks,
  };
}

/** Where a budget's period stands today: under way, still to come, or over */
export type BudgetPhase = "active" | "upcoming" | "ended";

export const phaseOf = (period_start: string, period_end: string, today: string): BudgetPhase =>
  today < period_start ? "upcoming" : today > period_end ? "ended" : "active";

/** A month of a budget: its targets, what is recorded so far, and how the net result compares */
export type BudgetMonth = {
  /** `YYYY-MM` */
  month: string;
  from: string;
  to: string;
  days: number;
  recorded_days: number;
  state: "not-started" | "in-progress" | "ended";
  revenue_target: number;
  expense_limit: number;
  /** The targets for the recorded days only: a month under way is compared with these */
  revenue_target_to_date: number;
  expense_limit_to_date: number;
  revenue_actual: number | null;
  expenses_actual: number | null;
  /** Net result (revenue − expenses) against its target to date: within 5% is close; null before the month starts */
  result: "ahead" | "close" | "behind" | null;
};

/** The plan month by month against what is recorded. As in `compareWithActuals`, today is not counted yet. */
export function monthsOf(plan: BudgetPlan, actual: ActualDay[], today: string): BudgetMonth[] {
  const lastRecorded = addDays(today, -1);
  const recorded = new Map(actual.map((a) => [a.date, a]));
  const months = new Map<string, BudgetMonth>();
  for (const d of plan.daily) {
    const key = d.date.slice(0, 7);
    const m =
      months.get(key) ??
      ({ month: key, from: d.date, to: d.date, days: 0, recorded_days: 0, state: "not-started", revenue_target: 0, expense_limit: 0, revenue_target_to_date: 0, expense_limit_to_date: 0, revenue_actual: null, expenses_actual: null, result: null } satisfies BudgetMonth);
    m.to = d.date;
    m.days += 1;
    m.revenue_target = round2(m.revenue_target + d.revenue);
    m.expense_limit = round2(m.expense_limit + d.expenses);
    if (d.date <= lastRecorded) {
      const a = recorded.get(d.date);
      m.recorded_days += 1;
      m.revenue_target_to_date = round2(m.revenue_target_to_date + d.revenue);
      m.expense_limit_to_date = round2(m.expense_limit_to_date + d.expenses);
      m.revenue_actual = round2((m.revenue_actual ?? 0) + (a?.revenue ?? 0));
      m.expenses_actual = round2((m.expenses_actual ?? 0) + (a?.expenses ?? 0));
    }
    months.set(key, m);
  }
  return [...months.values()].map((m) => {
    if (m.recorded_days === 0) return m;
    const target = m.revenue_target_to_date - m.expense_limit_to_date;
    const net = (m.revenue_actual ?? 0) - (m.expenses_actual ?? 0);
    // 5% of the net target; a target near zero is measured against the revenue target instead
    const base = Math.max(Math.abs(target), Math.abs(m.revenue_target_to_date) * 0.1, 1);
    const gap = (net - target) / base;
    return { ...m, state: m.recorded_days === m.days ? "ended" : "in-progress", result: gap > 0.05 ? "ahead" : gap < -0.05 ? "behind" : "close" };
  });
}
