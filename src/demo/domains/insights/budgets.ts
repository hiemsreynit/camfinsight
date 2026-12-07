import "server-only";

import type { TargetBudgetDto, WhatIfScenarioResponse, WhatIfScenarios } from "@/lib/api/forecasting";
import { DemoError, invalid } from "../../core/http";
import type { Ctx } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { dateAgo, daysAgo, isoNow, newId, round2, stableId } from "../../core/util";
import { BRANCH, USER } from "../../seed/core";
import { simulate } from "./forecast";
import { buildModel, daysBetween, expectedIncome, monthTotal, months } from "./model";

/** The plan a budget keeps: the What-if result saved by the forecasting screen (see features/forecasting/budget-model) */
type PlanDay = { date: string; revenue: number; expenses: number; cash: number; forecast_revenue: number; forecast_expenses: number; forecast_cash: number };
export type BudgetPlan = {
  version: 1;
  currency: "USD";
  horizon_days: number;
  scenario_name: string;
  scenarios: WhatIfScenarios;
  totals: { scenario: WhatIfScenarioResponse["scenario"]; forecast: WhatIfScenarioResponse["baseline"]["p50"] };
  daily: PlanDay[];
};

export type Budget = TargetBudgetDto<BudgetPlan>;

/** Share of spending that is buying goods (the rest is rent, salaries, utilities…) */
const GOODS_SHARE_OF_SPENDING = 0.52;

function planFrom(sim: WhatIfScenarioResponse, scenarios: WhatIfScenarios): BudgetPlan {
  return {
    version: 1,
    currency: "USD",
    horizon_days: sim.horizon_days,
    scenario_name: sim.scenario_name,
    scenarios,
    totals: { scenario: sim.scenario, forecast: sim.baseline.p50 },
    daily: sim.daily.map((d) => ({
      date: d.date,
      revenue: round2(d.scenario_revenue_p50 ?? 0),
      expenses: round2(d.scenario_expenses_p50 ?? 0),
      cash: round2(d.scenario_cash_p50),
      forecast_revenue: round2(d.baseline_revenue_p50 ?? 0),
      forecast_expenses: round2(d.baseline_expenses_p50 ?? 0),
      forecast_cash: round2(d.baseline_cash_p50),
    })),
  };
}

/** A plan for a period that may have started already, from the monthly model of its scope */
function seedPlan(db: DemoDb, name: string, branchId: string | null, startDaysAgo: number, horizon: number, scenarios: WhatIfScenarios): BudgetPlan {
  const model = buildModel(db, branchId);
  const recent = months(db).slice(-4, -1).map((m) => monthTotal(db, branchId, m));
  const income = recent.reduce((s, m) => s + m.income, 0) / Math.max(recent.length, 1);
  const expense = recent.reduce((s, m) => s + m.expense, 0) / Math.max(recent.length, 1);
  const sim = simulate({
    db,
    branchId,
    start: dateAgo(startDaysAgo),
    horizon,
    at: (day) => expectedIncome(model, day),
    opening_cash: round2(income * 1.4),
    monthly_operating_expenses: round2(expense * (1 - GOODS_SHARE_OF_SPENDING)),
    cost_of_goods_pct: income ? round2(((expense * GOODS_SHARE_OF_SPENDING) / income) * 100) : 40,
    safety_buffer: 0,
    exchange_rate: db.core.business.exchange_rate,
    scenario_name: name,
    scenarios,
    historyDays: 395,
  });
  return planFrom(sim, scenarios);
}

export function seedBudgets(db: DemoDb): Budget[] {
  const make = (key: string, name: string, branchId: string | null, startDaysAgo: number, horizon: number, scenarios: WhatIfScenarios): Budget => ({
    target_budget_id: stableId(`target-budget:${key}`),
    name,
    branch_id: branchId,
    period_start: dateAgo(startDaysAgo),
    period_end: dateAgo(startDaysAgo - horizon + 1),
    plan: seedPlan(db, name, branchId, startDaysAgo, horizon, scenarios),
    created_by_user_id: USER.owner,
    created_at: daysAgo(Math.max(startDaysAgo, 0) + 3, 16, 20),
  });
  return [
    make("year-end", "Year-end and New Year push", null, 36, 90, { supplier_price_rise: { pct: 4, start_in_days: 20 } }),
    make("kampot-supplier", "Kampot: supplier price rise", BRANCH.kampot, 20, 60, { supplier_price_rise: { pct: 6, start_in_days: 0 } }),
    make("rainy-season", "Rainy season plan", null, 150, 90, { sales_drop: { pct: 8, start_in_days: 0, duration_days: 60 } }),
    make("siem-reap-second-shop", "Siem Reap second shop", BRANCH.siemReap, -25, 120, {
      new_branch: { start_in_days: 30, expected_monthly_revenue: 6500, monthly_fixed_costs: 900, setup_cost: 5000, ramp_up_days: 60 },
    }),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export const budgetNotFound = () => new DemoError(404, "TARGET_BUDGET_NOT_FOUND", "Target budget not found.");

/** A branch manager sees the budgets of their own branch only */
export const visibleBudgets = (ctx: Ctx, rows: Budget[]) => {
  const scope = ctx.branchScope(null);
  return scope ? rows.filter((b) => b.branch_id === scope) : rows;
};

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Validates a create/update body into the stored fields */
export function readBudgetBody(ctx: Ctx): Pick<Budget, "name" | "branch_id" | "period_start" | "period_end" | "plan"> {
  const body = ctx.body ?? {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) throw invalid("Give the budget a name.", { name: "required" });
  if (name.length > 100) throw invalid("The name can be at most 100 characters.", { name: "too_long" });
  if (!isDay(body.period_start) || !isDay(body.period_end) || body.period_end < body.period_start) {
    throw invalid("The period needs a start and an end day, the end not before the start.", { period: "invalid" });
  }
  if (daysBetween(body.period_start, body.period_end) > 400) throw invalid("A budget can cover at most 400 days.", { period: "too_long" });
  if (!body.plan || typeof body.plan !== "object" || !Array.isArray(body.plan.daily)) throw invalid("The budget has no plan.", { plan: "required" });
  const requested: string | null = typeof body.branch_id === "string" && body.branch_id ? body.branch_id : null;
  if (requested && !ctx.db.core.branches.some((b) => b.branch_id === requested)) throw invalid("That branch doesn't exist.", { branch_id: "invalid" });
  const scope = ctx.branchScope(requested);
  return { name, branch_id: scope, period_start: body.period_start, period_end: body.period_end, plan: body.plan as BudgetPlan };
}

export const newBudget = (ctx: Ctx, fields: ReturnType<typeof readBudgetBody>): Budget => ({
  target_budget_id: newId(),
  ...fields,
  created_by_user_id: ctx.user.user_id,
  created_at: isoNow(),
});

