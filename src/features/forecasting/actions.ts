"use server";

import { getBankAccountsSummary } from "@/lib/api/banking";
import { getMyBusiness } from "@/lib/api/business";
import {
  deleteTargetBudget,
  forecastRevenue,
  getTargetBudget,
  isTransfer,
  listTargetBudgets,
  saveTargetBudget,
  type TargetBudgetDto,
  listAllPostedTransactions,
  listForecastCategories,
  simulateWhatIfScenario,
  type ForecastReliability,
  type WhatIfScenarioResponse,
  type WhatIfScenarios,
} from "@/lib/api/forecasting";
import { listBranches } from "@/lib/api/integrations";
import { phnomPenhDay } from "@/lib/format";
import {
  MAX_HORIZON,
  MIN_HISTORY_DAYS,
  MIN_HORIZON,
  addDays,
  costSplit,
  dailyRevenue,
  defaultGoodsCategory,
  historyDays,
  perMonth,
  recentCosts,
  revenueBetween,
  totalsOf,
  type DailyPoint,
  type ForecastDay,
  type Movement,
  type Totals,
} from "./forecast-math";
import { actualDays, monthsOf, phaseOf, type ActualDay, type BudgetMonth, type BudgetPhase, type BudgetPlan } from "./budget-model";
import { budgets as budgetText, loadError } from "./content";

type Fail = { ok: false; message: string };
const fail = (err: unknown, fallback: string): Fail => ({ ok: false, message: err instanceof Error && err.message ? err.message : fallback });
const clampHorizon = (days: number) => Math.min(MAX_HORIZON, Math.max(MIN_HORIZON, Math.round(days)));

/** Every posted income and expense in USD (only those dated in `range`, when given); transfers between the
    business's own accounts are neither */
async function movements(range?: { from: string; to: string }): Promise<Movement[]> {
  const txs = await listAllPostedTransactions(range ?? {});
  return txs.flatMap((tx) => {
    const date = tx.transaction_date?.slice(0, 10);
    const amount = Number(tx.usd_equivalent ?? tx.original_amount ?? 0);
    if (tx.status !== "POSTED" || isTransfer(tx) || !date || !Number.isFinite(amount) || amount <= 0) return [];
    return [{ date, type: tx.transaction_type, amount, branch_id: tx.branch_id ?? null, category_id: tx.business_category_id ?? null }];
  });
}

const activeBranches = async () => (await listBranches()).filter((b) => b.is_active).map((b) => ({ branch_id: b.branch_id, name: b.branch_name }));

const toDays = (forecast: { date: string; p10: number; p50: number; p90: number; holiday?: string | null }[]): ForecastDay[] =>
  forecast.map((d) => ({ date: d.date, p10: Math.max(0, d.p10), p50: Math.max(0, d.p50), p90: Math.max(0, d.p90), holiday: d.holiday ?? null }));

export type BranchHistory = { branch_id: string; name: string; days: number };

export type ForecastView =
  | {
      status: "READY";
      today: string;
      horizon: number;
      branch_id: string | null;
      exchange_rate: number;
      run_at: string;
      engine: string;
      /** Recorded daily revenue (the chart's recorded weeks) */
      history: DailyPoint[];
      history_days: number;
      forecast: ForecastDay[];
      totals: Totals;
      /** % change of the expected total versus the same number of recorded days before today */
      growth_pct: number | null;
      reliability: ForecastReliability;
      branches: BranchHistory[];
    }
  | {
      status: "NOT_ENOUGH_DATA";
      today: string;
      branch_id: string | null;
      history_days: number;
      required_days: number;
      /** The recorded days so far (a short history: shown as bars) */
      recorded: DailyPoint[];
      revenue: number;
      expenses: number;
    };

/** The revenue forecast for the top bar's scope (all branches or one) over `horizon` days from today */
export async function loadForecastAction(input: { horizon: number; branch_id: string | null }): Promise<{ ok: true; view: ForecastView } | Fail> {
  try {
    const today = phnomPenhDay(new Date());
    const horizon = clampHorizon(input.horizon);
    const [all, business, branches] = await Promise.all([movements(), getMyBusiness(), activeBranches()]);
    const history = dailyRevenue(all, today, input.branch_id);
    const days = historyDays(history);
    if (days < MIN_HISTORY_DAYS) {
      const costs = recentCosts(all, today, input.branch_id);
      return {
        ok: true,
        view: { status: "NOT_ENOUGH_DATA", today, branch_id: input.branch_id, history_days: days, required_days: MIN_HISTORY_DAYS, recorded: history, revenue: costs.revenue, expenses: costs.expenses },
      };
    }
    const res = await forecastRevenue({ historical_data: history, horizon_days: horizon, branch_id: input.branch_id, currency: "USD" });
    const forecast = toDays(res.forecast);
    const totals = totalsOf(forecast);
    const before = revenueBetween(history, addDays(today, -horizon), addDays(today, -1));
    return {
      ok: true,
      view: {
        status: "READY",
        today,
        horizon,
        branch_id: input.branch_id,
        exchange_rate: business.exchange_rate,
        run_at: new Date().toISOString(),
        engine: res.engine,
        history: history.filter((p) => p.date >= addDays(today, -7 * 13)),
        history_days: res.history_days ?? days,
        forecast,
        totals,
        growth_pct: before > 0 ? Math.round(((totals.p50 - before) / before) * 1000) / 10 : (res.summary.projected_growth_rate ?? null),
        reliability: res.reliability,
        branches: branches.map((b) => ({ ...b, days: historyDays(dailyRevenue(all, today, b.branch_id)) })),
      },
    };
  } catch (err) {
    return fail(err, loadError.forecast);
  }
}

export type BranchForecast = {
  branch_id: string;
  name: string;
  history_days: number;
  /** Revenue over the last `horizon` days */
  recorded: number;
  /** Null when the branch has too little history for its own forecast */
  expected: Totals | null;
};

/** One forecast per active branch, for the Revenue tab's table */
export async function loadBranchForecastsAction(input: { horizon: number }): Promise<{ ok: true; rows: BranchForecast[] } | Fail> {
  try {
    const today = phnomPenhDay(new Date());
    const horizon = clampHorizon(input.horizon);
    const [all, branches] = await Promise.all([movements(), activeBranches()]);
    const rows = await Promise.all(
      branches.map(async (b): Promise<BranchForecast> => {
        const history = dailyRevenue(all, today, b.branch_id);
        const days = historyDays(history);
        const recorded = revenueBetween(history, addDays(today, -horizon), addDays(today, -1));
        if (days < MIN_HISTORY_DAYS) return { branch_id: b.branch_id, name: b.name, history_days: days, recorded, expected: null };
        const res = await forecastRevenue({ historical_data: history, horizon_days: horizon, branch_id: b.branch_id, currency: "USD" });
        return { branch_id: b.branch_id, name: b.name, history_days: days, recorded, expected: totalsOf(toDays(res.forecast)) };
      }),
    );
    return { ok: true, rows: rows.sort((a, b) => (b.expected?.p50 ?? -1) - (a.expected?.p50 ?? -1)) };
  } catch (err) {
    return fail(err, loadError.branches);
  }
}

export type WhatIfContext = {
  today: string;
  exchange_rate: number;
  branches: { branch_id: string; name: string }[];
  /** Expense categories with their spending over the recent window, most spent first */
  categories: { id: string; name: string; spend: number }[];
  goods_category_id: string | null;
  /** An average branch's monthly revenue over the recent window: the new-branch default */
  branch_monthly_revenue: number;
};

/** What the what-if form needs: branches, expense categories and a suggested supplier (cost of goods) category */
export async function loadWhatIfContextAction(): Promise<{ ok: true; context: WhatIfContext } | Fail> {
  try {
    const today = phnomPenhDay(new Date());
    const [all, business, branches, categories] = await Promise.all([movements(), getMyBusiness(), activeBranches(), listForecastCategories()]);
    const costs = recentCosts(all, today);
    const spend = costs.by_category;
    const expense = categories
      .filter((c) => c.category_type === "EXPENSE" && c.is_active)
      .map((c) => ({ id: c.business_category_id, name: c.category_name, spend: spend[c.business_category_id] ?? 0 }))
      .sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name));
    const branch_monthly_revenue = Math.round(perMonth(costs.revenue, costs.days) / Math.max(branches.length, 1));
    return {
      ok: true,
      context: { today, exchange_rate: business.exchange_rate, branches, categories: expense, goods_category_id: defaultGoodsCategory(expense, spend), branch_monthly_revenue },
    };
  } catch (err) {
    return fail(err, loadError.whatIf);
  }
}

export type WhatIfInput = {
  name: string;
  horizon: number;
  branch_id: string | null;
  /** The supplier category whose share of revenue is the cost of goods; null = none */
  goods_category_id: string | null;
  scenarios: WhatIfScenarios;
};

export type WhatIfResult = {
  simulation: WhatIfScenarioResponse;
  /** What the simulation started from, shown under the results */
  basis: { opening_cash: number; monthly_operating_expenses: number; cost_of_goods_pct: number };
};

/** Runs the scenario on the AI service with today's cash, recent costs and the scope's revenue history */
export async function runWhatIfAction(input: WhatIfInput): Promise<{ ok: true; result: WhatIfResult } | Fail> {
  try {
    const today = phnomPenhDay(new Date());
    const [all, business, cash] = await Promise.all([
      movements(),
      getMyBusiness(),
      getBankAccountsSummary(input.branch_id ? { branchId: input.branch_id } : undefined),
    ]);
    const history = dailyRevenue(all, today, input.branch_id);
    if (historyDays(history) < MIN_HISTORY_DAYS) return { ok: false, message: loadError.notEnoughForWhatIf };
    const opening_cash = cash.total_cash_usd;
    if (opening_cash === undefined || !Number.isFinite(opening_cash)) return { ok: false, message: loadError.noCash };
    const { cost_of_goods_pct, monthly_operating_expenses } = costSplit(recentCosts(all, today, input.branch_id), input.goods_category_id);
    const simulation = await simulateWhatIfScenario({
      historical_data: history,
      horizon_days: clampHorizon(input.horizon),
      branch_id: input.branch_id,
      currency: "USD",
      opening_cash,
      monthly_operating_expenses,
      cost_of_goods_pct,
      exchange_rate: business.exchange_rate,
      output_currency: "USD",
      scenario_name: input.name.trim().slice(0, 100) || undefined,
      scenarios: input.scenarios,
    });
    return { ok: true, result: { simulation, basis: { opening_cash, monthly_operating_expenses, cost_of_goods_pct } } };
  } catch (err) {
    return fail(err, loadError.whatIf);
  }
}

/* ─── Target budgets (spec 2.11) ─────────────────────────────────────────────────────────────────────── */

export type TargetBudgetRow = {
  id: string;
  name: string;
  branch_id: string | null;
  branch_name: string | null;
  period_start: string;
  period_end: string;
  /** Expected revenue and expenses for the whole period (the scenario's P50 line) */
  revenue: number;
  expenses: number;
  created_at: string;
};

const asPlan = (dto: TargetBudgetDto) => dto.plan as unknown as BudgetPlan;

async function branchNames(): Promise<Map<string, string>> {
  return new Map((await listBranches()).map((b) => [b.branch_id, b.branch_name]));
}

/** The business's target budgets, newest first */
export async function listTargetBudgetsAction(): Promise<{ ok: true; rows: TargetBudgetRow[] } | Fail> {
  try {
    const [budgets, names] = await Promise.all([listTargetBudgets(), branchNames()]);
    return {
      ok: true,
      rows: budgets.map((b) => {
        const plan = asPlan(b);
        return {
          id: b.target_budget_id,
          name: b.name,
          branch_id: b.branch_id,
          branch_name: b.branch_id ? (names.get(b.branch_id) ?? null) : null,
          period_start: b.period_start,
          period_end: b.period_end,
          revenue: plan.totals?.scenario?.p50?.total_revenue ?? 0,
          expenses: plan.totals?.scenario?.p50?.total_expenses ?? 0,
          created_at: b.created_at,
        };
      }),
    };
  } catch (err) {
    return fail(err, budgetText.loadFailed);
  }
}

export type BudgetSummary = TargetBudgetRow & { phase: BudgetPhase };
export type BudgetMonthsView = { budget: BudgetSummary; months: BudgetMonth[] };

/**
 * The What-if tab's budgets: every saved one with where its period stands, the current budget (the newest one
 * under way, else the next to start) and the previous one (the latest to end), each month by month against
 * what is recorded. Transactions are read once, and only when a budget has started.
 */
export async function loadBudgetsOverviewAction(): Promise<{ ok: true; today: string; budgets: BudgetSummary[]; current: BudgetMonthsView | null; previous: BudgetMonthsView | null } | Fail> {
  try {
    const today = phnomPenhDay(new Date());
    const [dtos, names] = await Promise.all([listTargetBudgets(), branchNames()]);
    const rows = dtos.map((b) => {
      const plan = asPlan(b);
      const summary: BudgetSummary = {
        id: b.target_budget_id,
        name: b.name,
        branch_id: b.branch_id,
        branch_name: b.branch_id ? (names.get(b.branch_id) ?? null) : null,
        period_start: b.period_start,
        period_end: b.period_end,
        revenue: plan.totals?.scenario?.p50?.total_revenue ?? 0,
        expenses: plan.totals?.scenario?.p50?.total_expenses ?? 0,
        created_at: b.created_at,
        phase: phaseOf(b.period_start, b.period_end, today),
      };
      return { summary, plan };
    });
    const current = rows.find((r) => r.summary.phase === "active") ?? rows.filter((r) => r.summary.phase === "upcoming").sort((a, b) => a.summary.period_start.localeCompare(b.summary.period_start))[0];
    const previous = rows.filter((r) => r.summary.phase === "ended").sort((a, b) => b.summary.period_end.localeCompare(a.summary.period_end))[0];
    // Only the days the two budgets compare: their periods up to today, not the business's whole history
    const compared = [current, previous].filter((r): r is (typeof rows)[number] => !!r && r.summary.phase !== "upcoming");
    const from = compared.map((r) => r.summary.period_start).sort()[0];
    const to = compared.map((r) => (r.summary.period_end < today ? r.summary.period_end : today)).sort().at(-1);
    const all = from && to ? await movements({ from, to }) : [];
    const months = (r: (typeof rows)[number] | undefined): BudgetMonthsView | null => {
      if (!r || !Array.isArray(r.plan?.daily)) return r ? { budget: r.summary, months: [] } : null;
      const through = today < r.summary.period_end ? today : r.summary.period_end;
      const actual = through >= r.summary.period_start ? actualDays(all, r.summary.period_start, through, r.summary.branch_id) : [];
      return { budget: r.summary, months: monthsOf(r.plan, actual, today) };
    };
    return { ok: true, today, budgets: rows.map((r) => r.summary), current: months(current), previous: months(previous) };
  } catch (err) {
    return fail(err, budgetText.loadFailed);
  }
}

/** Saves a What-if result as a target budget; its period is the plan's first to last day */
export async function saveTargetBudgetAction(input: { name: string; branch_id: string | null; plan: BudgetPlan }): Promise<{ ok: true; id: string } | Fail> {
  try {
    const first = input.plan.daily[0]?.date;
    const last = input.plan.daily.at(-1)?.date;
    if (!first || !last) return { ok: false, message: budgetText.saveFailed };
    const saved = await saveTargetBudget({
      name: input.name.trim().slice(0, 100),
      branch_id: input.branch_id,
      period_start: first,
      period_end: last,
      plan: input.plan as unknown as Record<string, unknown>,
    });
    return { ok: true, id: saved.target_budget_id };
  } catch (err) {
    return fail(err, budgetText.saveFailed);
  }
}

export async function deleteTargetBudgetAction(id: string): Promise<{ ok: true } | Fail> {
  try {
    await deleteTargetBudget(id);
    return { ok: true };
  } catch (err) {
    return fail(err, budgetText.deleteFailed);
  }
}

export type BudgetView = {
  id: string;
  name: string;
  branch_id: string | null;
  branch_name: string | null;
  period_start: string;
  period_end: string;
  created_at: string;
  plan: BudgetPlan;
  today: string;
  actual: ActualDay[];
};

/** One target budget with what is recorded in its scope and period so far */
export async function loadBudgetAction(id: string): Promise<{ ok: true; view: BudgetView } | { ok: false; message: string; notFound?: boolean }> {
  try {
    const today = phnomPenhDay(new Date());
    const [budget, names] = await Promise.all([getTargetBudget(id), branchNames()]);
    const plan = asPlan(budget);
    const through = today < budget.period_end ? today : budget.period_end;
    // Only the budget's own days so far: the business's whole history isn't needed here
    const all = through >= budget.period_start ? await movements({ from: budget.period_start, to: through }) : [];
    return {
      ok: true,
      view: {
        id: budget.target_budget_id,
        name: budget.name,
        branch_id: budget.branch_id,
        branch_name: budget.branch_id ? (names.get(budget.branch_id) ?? null) : null,
        period_start: budget.period_start,
        period_end: budget.period_end,
        created_at: budget.created_at,
        plan,
        today,
        actual: through >= budget.period_start ? actualDays(all, budget.period_start, through, budget.branch_id) : [],
      },
    };
  } catch (err) {
    const notFound = err instanceof Error && /TARGET_BUDGET_NOT_FOUND|not found/i.test(err.message);
    return { ...fail(err, budgetText.loadFailed), notFound };
  }
}
