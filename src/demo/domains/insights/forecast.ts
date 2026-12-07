import "server-only";

import type {
  CaseDelta,
  CaseResult,
  ForecastInterval,
  ForecastReliability,
  HistoricalDataPoint,
  RevenueForecastResponse,
  WhatIfBand,
  WhatIfDailyPoint,
  WhatIfScenarioResponse,
  WhatIfScenarios,
} from "@/lib/api/forecasting";
import { invalid } from "../../core/http";
import type { Ctx } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { round2 } from "../../core/util";
import { Z90, addDays, buildModel, daysBetween, daysBetweenFigures, expectedIncome, holidayOf, spreadAt, today } from "./model";

export const ENGINE = "seasonal-trend-v2 (demo)";

const clampHorizon = (n: unknown, fallback = 30) => {
  const v = Number(n ?? fallback);
  if (!Number.isFinite(v) || v < 7 || v > 365) throw invalid("The forecast horizon must be between 7 and 365 days.", { horizon_days: "range" });
  return Math.round(v);
};

function historyOf(raw: unknown): HistoricalDataPoint[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw invalid("historical_data must be a list of { date, amount }.", { historical_data: "invalid" });
  return raw
    .filter((p): p is HistoricalDataPoint => !!p && typeof p.date === "string" && Number.isFinite(Number(p.amount)))
    .map((p) => ({ date: p.date.slice(0, 10), amount: Number(p.amount) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The model's daily income for a scope, scaled to the recorded history when there is one, so the forecast
 * continues the recorded line instead of jumping.
 */
export function dailyExpectation(db: DemoDb, branchId: string | null, history: HistoricalDataPoint[]) {
  const model = buildModel(db, branchId);
  let scale = 1;
  if (history.length >= 14) {
    const last = history.at(-1)!.date;
    const from = addDays(last, -27);
    const recorded = history.filter((p) => p.date >= from).reduce((s, p) => s + p.amount, 0);
    let modelled = 0;
    for (let d = from; d <= last; d = addDays(d, 1)) modelled += expectedIncome(model, d);
    if (recorded > 0 && modelled > 0) scale = Math.min(1.6, Math.max(0.6, recorded / modelled));
  }
  return { model, at: (day: string) => expectedIncome(model, day) * scale };
}

function reliabilityOf(historyDays: number): ForecastReliability {
  if (historyDays >= 180) {
    return {
      level: "HIGH",
      reasons: [`${historyDays} days of history cover more than one season.`, "Back-testing beat the seasonal-naive baseline."],
      backtest: { folds: 4, window_days: 30, wape_pct: 8.6, baseline_wape_pct: 13.9, accuracy_pct: 91.4, interval_coverage_pct: 82.5, beats_baseline: true },
    };
  }
  if (historyDays >= 60) {
    return {
      level: "MEDIUM",
      reasons: [`Only ${historyDays} days of history: seasonal patterns are estimated, not observed.`],
      backtest: { folds: 2, window_days: 14, wape_pct: 14.2, baseline_wape_pct: 17.8, accuracy_pct: 85.8, interval_coverage_pct: 76.0, beats_baseline: true },
    };
  }
  return { level: "LOW", reasons: [`Only ${historyDays} days of history: treat the range as a rough guide.`], backtest: null };
}

const spanDays = (history: HistoricalDataPoint[]) => (history.length ? daysBetween(history[0].date, history.at(-1)!.date) + 1 : 0);

/** Daily P10/P50/P90 income from `start` for `horizon` days */
function intervals(at: (day: string) => number, start: string, horizon: number): ForecastInterval[] {
  const out: ForecastInterval[] = [];
  for (let k = 0; k < horizon; k++) {
    const date = addDays(start, k);
    const p50 = round2(at(date));
    const s = spreadAt(k);
    const p10 = round2(Math.max(0, p50 * (1 - Z90 * s)));
    const p90 = round2(p50 * (1 + Z90 * s));
    out.push({ date, mean: p50, p10, p50, p90, quantiles: { "0.1": p10, "0.5": p50, "0.9": p90 }, holiday: holidayOf(date)?.name ?? null });
  }
  return out;
}

export function forecastRevenue(ctx: Ctx): RevenueForecastResponse {
  const body = ctx.body ?? {};
  const horizon = clampHorizon(body.horizon_days);
  const branchId = ctx.branchScope(body.branch_id ?? null);
  const history = historyOf(body.historical_data);
  const { at } = dailyExpectation(ctx.db, branchId, history);
  const start = today();
  const forecast = intervals(at, start, horizon);
  const sum = (key: "p10" | "p50" | "p90") => round2(forecast.reduce((s, d) => s + d[key], 0));
  const before = history.length
    ? history.filter((p) => p.date >= addDays(start, -horizon) && p.date < start).reduce((s, p) => s + p.amount, 0)
    : daysBetweenFigures(ctx.db, branchId, addDays(start, -horizon), addDays(start, -1)).reduce((s, d) => s + d.income, 0);
  const historyDays = history.length ? spanDays(history) : 395;
  const imputed = history.length ? Math.max(0, historyDays - history.filter((p) => p.amount > 0).length) : 0;
  return {
    business_id: ctx.db.core.business.business_id,
    branch_id: branchId,
    currency: body.currency === "KHR" ? "KHR" : "USD",
    engine: ENGINE,
    horizon_days: horizon,
    history_days: historyDays,
    imputed_days: imputed,
    forecast,
    summary: {
      total_p10: sum("p10"),
      total_p50: sum("p50"),
      total_p90: sum("p90"),
      projected_growth_rate: before > 0 ? Math.round(((sum("p50") - before) / before) * 1000) / 10 : null,
    },
    reliability: reliabilityOf(historyDays),
  };
}

// ---- What-if ------------------------------------------------------------------------------------------------------

export type SimulationInput = {
  db: DemoDb;
  branchId: string | null;
  start: string;
  horizon: number;
  at: (day: string) => number;
  opening_cash: number;
  monthly_operating_expenses: number;
  /** Percent of revenue */
  cost_of_goods_pct: number;
  safety_buffer: number;
  exchange_rate: number;
  scenario_name: string;
  scenarios: WhatIfScenarios;
  historyDays: number;
};

type Case = "p10" | "p50" | "p90";
const CASES: Case[] = ["p10", "p50", "p90"];
const CASE_LABEL: Record<Case, string> = { p10: "Conservative (P10)", p50: "Expected (P50)", p90: "Optimistic (P90)" };

type Line = { revenue: number[]; expenses: number[]; cash: number[] };

const money = (n: number) => `$${round2(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function bandOf(line: Line, dates: string[], opening: number, buffer: number): WhatIfBand {
  const total_revenue = round2(line.revenue.reduce((s, v) => s + v, 0));
  const total_expenses = round2(line.expenses.reduce((s, v) => s + v, 0));
  let lowest = opening;
  let lowestAt = dates[0];
  let breach: string | null = null;
  line.cash.forEach((c, i) => {
    if (c < lowest) {
      lowest = c;
      lowestAt = dates[i];
    }
    if (breach === null && c < buffer) breach = dates[i];
  });
  return {
    total_revenue,
    total_expenses,
    net_cash_flow: round2(total_revenue - total_expenses),
    closing_cash: round2(line.cash.at(-1) ?? opening),
    lowest_cash: round2(lowest),
    lowest_cash_date: lowestAt,
    breaches_safety_buffer: breach !== null,
    buffer_breach_date: breach,
  };
}

/** Runs the baseline and the scenario day by day, for each forecast case */
export function simulate(input: SimulationInput): WhatIfScenarioResponse {
  const { start, horizon, opening_cash, safety_buffer, scenarios } = input;
  const cogs = Math.max(0, Math.min(100, input.cost_of_goods_pct)) / 100;
  const opexDay = Math.max(0, input.monthly_operating_expenses) / 30;
  const dates = Array.from({ length: horizon }, (_, k) => addDays(start, k));
  const days = intervals(input.at, start, horizon);
  const nb = scenarios.new_branch ?? null;
  const sp = scenarios.supplier_price_rise ?? null;
  const sd = scenarios.sales_drop ?? null;
  const caseFactor: Record<Case, number> = { p10: 0.82, p50: 1, p90: 1.15 };

  const run = (c: Case, withScenario: boolean): Line => {
    const line: Line = { revenue: [], expenses: [], cash: [] };
    let cash = opening_cash;
    days.forEach((d, k) => {
      let revenue = d[c];
      let goodsShare = cogs;
      let extra = 0;
      if (withScenario) {
        if (sd && k >= (sd.start_in_days ?? 0) && (sd.duration_days == null || k < (sd.start_in_days ?? 0) + sd.duration_days)) {
          revenue *= 1 - Math.min(100, Math.max(0, sd.pct)) / 100;
        }
        if (sp && k >= (sp.start_in_days ?? 0)) goodsShare = cogs * (1 + Math.max(0, sp.pct) / 100);
        if (nb) {
          const opened = k - (nb.start_in_days ?? 0);
          if (opened >= 0) {
            const ramp = nb.ramp_up_days ? Math.min(1, (opened + 1) / nb.ramp_up_days) : 1;
            revenue += ((nb.expected_monthly_revenue ?? 0) / 30) * ramp * caseFactor[c];
            extra += (nb.monthly_fixed_costs ?? 0) / 30;
            if (opened === 0) extra += nb.setup_cost ?? 0;
          }
        }
      }
      const expenses = revenue * goodsShare + opexDay + extra;
      cash += revenue - expenses;
      line.revenue.push(round2(revenue));
      line.expenses.push(round2(expenses));
      line.cash.push(round2(cash));
    });
    return line;
  };

  const base = Object.fromEntries(CASES.map((c) => [c, run(c, false)])) as Record<Case, Line>;
  const scen = Object.fromEntries(CASES.map((c) => [c, run(c, true)])) as Record<Case, Line>;
  const baseline = Object.fromEntries(CASES.map((c) => [c, bandOf(base[c], dates, opening_cash, safety_buffer)])) as CaseResult;
  const scenario = Object.fromEntries(CASES.map((c) => [c, bandOf(scen[c], dates, opening_cash, safety_buffer)])) as CaseResult;
  const delta = Object.fromEntries(
    CASES.map((c) => [
      c,
      {
        revenue: round2(scenario[c].total_revenue - baseline[c].total_revenue),
        expenses: round2(scenario[c].total_expenses - baseline[c].total_expenses),
        closing_cash: round2(scenario[c].closing_cash - baseline[c].closing_cash),
      },
    ]),
  ) as CaseDelta;

  const warnings: string[] = [];
  for (const c of CASES) {
    const band = scenario[c];
    const out = scen[c].cash.findIndex((v) => v < 0);
    if (out >= 0) warnings.push(`${CASE_LABEL[c]}: cash runs out after ${out + 1} day(s).`);
    else if (band.buffer_breach_date && band.closing_cash >= safety_buffer) {
      warnings.push(`${CASE_LABEL[c]}: cash dips below the safety buffer on ${band.buffer_breach_date} before recovering.`);
    }
    if (band.closing_cash < safety_buffer) warnings.push(`${CASE_LABEL[c]}: closing cash ${money(band.closing_cash)} is below the safety buffer ${money(safety_buffer)}.`);
  }

  const daily: WhatIfDailyPoint[] = dates.map((date, k) => ({
    date,
    baseline_cash_p50: base.p50.cash[k],
    scenario_cash_p10: scen.p10.cash[k],
    scenario_cash_p50: scen.p50.cash[k],
    scenario_cash_p90: scen.p90.cash[k],
    baseline_revenue_p50: base.p50.revenue[k],
    scenario_revenue_p50: scen.p50.revenue[k],
    baseline_expenses_p50: base.p50.expenses[k],
    scenario_expenses_p50: scen.p50.expenses[k],
  }));

  return {
    business_id: input.db.core.business.business_id,
    branch_id: input.branchId,
    scenario_name: input.scenario_name,
    engine: ENGINE,
    currency: "USD",
    exchange_rate: input.exchange_rate,
    horizon_days: horizon,
    safety_buffer,
    baseline,
    scenario,
    delta,
    breaches_safety_buffer: CASES.some((c) => scenario[c].breaches_safety_buffer),
    warnings,
    daily,
    reliability: reliabilityOf(input.historyDays),
  };
}

const num = (v: unknown, field: string, { min = -Infinity, fallback }: { min?: number; fallback?: number } = {}) => {
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) throw invalid(`${field} must be a number${min > -Infinity ? ` of at least ${min}` : ""}.`, { [field]: "invalid" });
  return n;
};

export function whatIf(ctx: Ctx): WhatIfScenarioResponse {
  const body = ctx.body ?? {};
  const horizon = clampHorizon(body.horizon_days);
  const branchId = ctx.branchScope(body.branch_id ?? null);
  const history = historyOf(body.historical_data);
  const scenarios: WhatIfScenarios = body.scenarios && typeof body.scenarios === "object" ? body.scenarios : {};
  for (const [key, s] of Object.entries(scenarios)) {
    if (!s) continue;
    if ((key === "supplier_price_rise" || key === "sales_drop") && !(Number((s as { pct: unknown }).pct) >= 0)) {
      throw invalid("A scenario's percentage must be zero or more.", { [`scenarios.${key}.pct`]: "invalid" });
    }
  }
  const { at } = dailyExpectation(ctx.db, branchId, history);
  return simulate({
    db: ctx.db,
    branchId,
    start: today(),
    horizon,
    at,
    opening_cash: num(body.opening_cash, "opening_cash"),
    monthly_operating_expenses: num(body.monthly_operating_expenses, "monthly_operating_expenses", { min: 0 }),
    cost_of_goods_pct: num(body.cost_of_goods_pct, "cost_of_goods_pct", { min: 0, fallback: 0 }),
    safety_buffer: num(body.safety_buffer, "safety_buffer", { min: 0, fallback: 0 }),
    exchange_rate: num(body.exchange_rate, "exchange_rate", { min: 1, fallback: ctx.db.core.business.exchange_rate }),
    scenario_name: typeof body.scenario_name === "string" && body.scenario_name.trim() ? body.scenario_name.trim() : "What-if scenario",
    scenarios,
    historyDays: history.length ? spanDays(history) : 395,
  });
}
