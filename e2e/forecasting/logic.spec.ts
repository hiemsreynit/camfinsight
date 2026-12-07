import { expect, test } from "@playwright/test";
import { actualDays, compareWithActuals, monthsOf, phaseOf, planFrom } from "../../src/features/forecasting/budget-model";
import {
  addDays,
  costSplit,
  dailyRevenue,
  defaultGoodsCategory,
  historyDays,
  holidaysIn,
  horizonTo,
  monthlyTotals,
  peakWeek,
  recentCosts,
  strongWeekdays,
  totalsOf,
  trendOf,
  weeklyChart,
  type DailyPoint,
  type ForecastDay,
  type Movement,
  lastIncome,
} from "../../src/features/forecasting/forecast-math";

const TODAY = "2026-11-18";
const income = (date: string, amount: number, branch_id: string | null = "b1"): Movement => ({ date, type: "INCOME", amount, branch_id, category_id: "sales" });
const expense = (date: string, amount: number, category_id = "rent", branch_id: string | null = "b1"): Movement => ({ date, type: "EXPENSE", amount, branch_id, category_id });

test("daily revenue ends yesterday, sums each day, follows the branch, and starts the forecast today", () => {
  const movements = [income("2026-11-01", 10), income("2026-11-01", 5), income("2026-11-10", 20, "b2"), income(TODAY, 99), expense("2026-11-02", 7)];
  const all = dailyRevenue(movements, TODAY);
  expect(all).toEqual([
    { date: "2026-11-01", amount: 15 },
    { date: "2026-11-10", amount: 20 },
    { date: "2026-11-17", amount: 0 },
  ]);
  expect(historyDays(all)).toBe(17);
  expect(dailyRevenue(movements, TODAY, "b2").map((p) => p.date)).toEqual(["2026-11-10", "2026-11-17"]);
  expect(dailyRevenue([], TODAY)).toEqual([]);
});

test("recent costs average the last 90 days, not the whole history (the $546.90 expenses bug)", () => {
  // An old expense two years back used to stretch the average over ~750 days
  const movements = [expense("2024-11-01", 100), ...Array.from({ length: 90 }, (_, i) => expense(addDays(TODAY, -1 - i), 50)), income("2026-11-17", 300)];
  const costs = recentCosts(movements, TODAY);
  expect(costs.days).toBe(90);
  expect(costs.expenses).toBe(4500);
  expect(costs.revenue).toBe(300);
  // A young business is averaged over its own days only
  const young = recentCosts([expense("2026-11-08", 100), expense("2026-11-17", 100)], TODAY);
  expect(young.days).toBe(10);
});

test("the supplier category becomes the cost of goods; the rest stays monthly operating costs", () => {
  const costs = { days: 30, revenue: 10_000, expenses: 7_000, by_category: { stock: 4_000, rent: 3_000 } };
  expect(costSplit(costs, "stock")).toEqual({ cost_of_goods_pct: 40, monthly_operating_expenses: 3_000 });
  expect(costSplit(costs, null)).toEqual({ cost_of_goods_pct: 0, monthly_operating_expenses: 7_000 });
  expect(costSplit({ ...costs, revenue: 0 }, "stock").cost_of_goods_pct).toBe(0);
  const categories = [{ id: "rent", name: "Rent" }, { id: "stock", name: "Inventory restock" }, { id: "idle", name: "Stock purchases" }];
  expect(defaultGoodsCategory(categories, costs.by_category)).toBe("stock");
  expect(defaultGoodsCategory([{ id: "rent", name: "Rent" }], costs.by_category)).toBeNull();
});

const forecastFrom = (start: string, days: number, value = 100, holiday: Record<number, string> = {}): ForecastDay[] =>
  Array.from({ length: days }, (_, i) => ({ date: addDays(start, i), p10: value * 0.8, p50: value, p90: value * 1.2, holiday: holiday[i] ?? null }));

test("the weekly chart uses 7-day blocks on each side of today, joins the lines and drops a short last block", () => {
  const history: DailyPoint[] = Array.from({ length: 21 }, (_, i) => ({ date: addDays(TODAY, -21 + i), amount: 10 }));
  const points = weeklyChart(history, forecastFrom(TODAY, 30), 4);
  // 3 recorded weeks (the 4th is before the history), 4 full forecast weeks (days 29–30 are left out)
  expect(points.map((p) => p.start)).toEqual(["2026-10-28", "2026-11-04", "2026-11-11", "2026-11-18", "2026-11-25", "2026-12-02", "2026-12-09"]);
  expect(points[2]).toEqual({ start: "2026-11-11", recorded: 70, expected: 70, band: null });
  expect(points[3]).toEqual({ start: TODAY, recorded: null, expected: 700, band: [560, 840] });
  const peaky = weeklyChart(history, [...forecastFrom(TODAY, 7), ...forecastFrom(addDays(TODAY, 7), 7, 300)], 4);
  expect(peakWeek(peaky)?.start).toBe("2026-11-25");
});

test("monthly totals split the forecast by calendar month, with partial months", () => {
  const months = monthlyTotals(forecastFrom(TODAY, 30));
  expect(months.map((m) => [m.month, m.days, m.first, m.last])).toEqual([
    ["2026-11", 13, TODAY, "2026-11-30"],
    ["2026-12", 17, "2026-12-01", "2026-12-17"],
  ]);
  expect(months[0].p50).toBe(1300);
  expect(totalsOf(forecastFrom(TODAY, 30))).toEqual({ p10: 2400, p50: 3000, p90: 3600 });
});

test("weekday pattern, holidays, trend and custom range", () => {
  // Saturdays (5) and Sundays (6) sell triple over 8 weeks
  const history: DailyPoint[] = Array.from({ length: 56 }, (_, i) => {
    const date = addDays("2026-09-21", i);
    const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
    return { date, amount: weekday >= 5 ? 300 : 100 };
  });
  expect(strongWeekdays(history).sort()).toEqual([5, 6]);
  expect(strongWeekdays(history.map((p) => ({ ...p, amount: 100 })))).toEqual([]);
  expect(holidaysIn(forecastFrom(TODAY, 10, 100, { 2: "Water Festival", 3: "Water Festival", 8: "Independence Day" }))).toEqual([
    { name: "Water Festival", date: "2026-11-20" },
    { name: "Independence Day", date: "2026-11-26" },
  ]);
  expect([trendOf(1.5), trendOf(5.7), trendOf(-3)]).toEqual(["steady", "growth", "decline"]);
  expect(horizonTo(TODAY, "2027-01-31")).toBe(75);
  expect(horizonTo(TODAY, "2026-11-20")).toBeNull(); // under 7 days
  expect(horizonTo(TODAY, "2028-01-01")).toBeNull(); // over 12 months
  expect(horizonTo(TODAY, "not a day")).toBeNull();
});

test("the what-if form turns into the AI service's scenarios, and refuses what it can't simulate", async () => {
  const { buildScenarios, initialForm, isPreset } = await import("../../src/features/forecasting/scenario-model");
  const defaults = { today: TODAY, goods_category_id: "stock", branch_monthly_revenue: 4200, branch: "all", name: "A" };
  expect([isPreset("supplier"), isPreset("nope"), isPreset(null)]).toEqual([true, false, false]);

  // Nothing on: nothing to run
  expect(buildScenarios(initialForm(null, defaults), TODAY).scenarios).toBeNull();

  // The new-branch preset, with the defaults (opening in 14 days, rent + other running costs = fixed costs)
  const branch = initialForm("new-branch", defaults);
  expect(branch.newBranch.sales).toBe("4200");
  expect(buildScenarios(branch, TODAY).scenarios).toEqual({
    new_branch: { start_in_days: 14, expected_monthly_revenue: 4200, monthly_fixed_costs: 700, setup_cost: 5000, ramp_up_days: 30 },
  });

  // All three together; "-10" for a drop is read as a 10% drop; "until the end" is no duration
  const all = initialForm(null, defaults);
  all.newBranch.on = true;
  all.supplier = { on: true, pct: "5", category: "stock", starts: TODAY };
  all.drop = { on: true, pct: "-10", starts: "2026-12-01", duration: "0" };
  expect(buildScenarios(all, TODAY).scenarios).toEqual({
    new_branch: { start_in_days: 14, expected_monthly_revenue: 4200, monthly_fixed_costs: 700, setup_cost: 5000, ramp_up_days: 30 },
    supplier_price_rise: { pct: 5, start_in_days: 0 },
    sales_drop: { pct: 10, start_in_days: 13, duration_days: null },
  });

  // Field checks: amounts, percentages, a category for the cost of goods, dates inside the period
  const bad = initialForm(null, defaults);
  bad.newBranch = { ...bad.newBranch, on: true, setup: "abc", opening: addDays(TODAY, 120) };
  bad.supplier = { on: true, pct: "0", category: "", starts: TODAY };
  bad.drop = { on: true, pct: "150", starts: addDays(TODAY, -1), duration: "30" };
  const result = buildScenarios(bad, TODAY);
  expect(result.scenarios).toBeNull();
  expect(result.errors).toEqual({ setup: "amount", opening: "date", supplierPct: "pct", category: "category", dropPct: "pct", dropStarts: "date" });
});

// ---- Target budgets (spec 2.11) ----------------------------------------------------------------------------------


const band = (revenue: number, expenses: number) => ({ total_revenue: revenue, total_expenses: expenses, net_cash_flow: revenue - expenses, closing_cash: 5000 + revenue - expenses, lowest_cash: 4000, lowest_cash_date: "2026-11-20", breaches_safety_buffer: false });
const cases = (revenue: number, expenses: number) => ({ p10: band(revenue * 0.8, expenses), p50: band(revenue, expenses), p90: band(revenue * 1.2, expenses) });
const day = (date: string, revenue: number, expenses: number) => ({
  date,
  baseline_cash_p50: 0,
  scenario_cash_p10: 0,
  scenario_cash_p50: 1000,
  scenario_cash_p90: 0,
  baseline_revenue_p50: revenue + 10,
  scenario_revenue_p50: revenue,
  baseline_expenses_p50: expenses,
  scenario_expenses_p50: expenses,
});

test.describe("target budgets", () => {
  const daily = ["2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13"].map((d) => day(d, 100, 40));
  const plan = planFrom({ name: "Q4", horizon: 30, scenarios: {}, daily, scenario: cases(400, 160), baseline: cases(440, 160) });

  test("FCS-B1 the plan keeps the scenario's day-by-day revenue and expenses, and the forecast's beside them", () => {
    expect(plan.daily[0]).toEqual({ date: "2026-11-10", revenue: 100, expenses: 40, cash: 1000, forecast_revenue: 110, forecast_expenses: 40, forecast_cash: 0 });
    expect(plan.totals.scenario.p50.total_revenue).toBe(400);
  });

  test("FCS-B2 an older ai-service without daily figures gets the totals spread evenly", () => {
    const old = daily.map(({ date, baseline_cash_p50, scenario_cash_p10, scenario_cash_p50, scenario_cash_p90 }) => ({ date, baseline_cash_p50, scenario_cash_p10, scenario_cash_p50, scenario_cash_p90 }));
    const even = planFrom({ name: "Q4", horizon: 30, scenarios: {}, daily: old, scenario: cases(400, 160), baseline: cases(440, 160) });
    expect(even.daily.map((d) => d.revenue)).toEqual([100, 100, 100, 100]);
    expect(even.daily[0].forecast_revenue).toBe(110);
  });

  test("FCS-B3 actual figures are summed per day for the scope; transfers never reach here", () => {
    const moves = [
      { date: "2026-11-10", type: "INCOME" as const, amount: 80, branch_id: "tk", category_id: null },
      { date: "2026-11-10", type: "INCOME" as const, amount: 30, branch_id: "aeon", category_id: null },
      { date: "2026-11-11", type: "EXPENSE" as const, amount: 25.5, branch_id: "tk", category_id: null },
      { date: "2026-11-30", type: "INCOME" as const, amount: 999, branch_id: "tk", category_id: null },
    ];
    expect(actualDays(moves, "2026-11-10", "2026-11-11", null)).toEqual([
      { date: "2026-11-10", revenue: 110, expenses: 0 },
      { date: "2026-11-11", revenue: 0, expenses: 25.5 },
    ]);
    expect(actualDays(moves, "2026-11-10", "2026-11-11", "tk")[0].revenue).toBe(80);
  });

  test("FCS-B4 the comparison runs to yesterday: today's sales are still coming in", () => {
    const actual = [
      { date: "2026-11-10", revenue: 90, expenses: 50 },
      { date: "2026-11-11", revenue: 130, expenses: 30 },
      { date: "2026-11-12", revenue: 500, expenses: 0 }, // today: not counted yet
    ];
    const c = compareWithActuals(plan, actual, "2026-11-12");
    expect([c.elapsed, c.total, c.through]).toEqual([2, 4, "2026-11-11"]);
    expect(c.revenue).toEqual({ actual: 220, budget: 200, gap: 20, pct: 10 });
    expect(c.expenses).toEqual({ actual: 80, budget: 80, gap: 0, pct: 0 });
    expect(c.points[1]).toMatchObject({ budget_revenue: 200, forecast_revenue: 220, actual_revenue: 220 });
    expect(c.points[2].actual_revenue).toBeNull(); // the actual line stops at the last recorded day
    expect(c.full).toEqual({ revenue: 400, expenses: 160, closing_cash: 1000 });
    // The week is under way: only its 2 recorded days are compared, not 2 days of actuals with 4 days of budget
    expect(c.weeks).toEqual([{ from: "2026-11-10", to: "2026-11-13", so_far: true, budget_revenue: 200, actual_revenue: 220, budget_expenses: 80, actual_expenses: 80 }]);
  });

  test("FCS-B5 before the period starts nothing is counted; after it ends, every day is", () => {
    const before = compareWithActuals(plan, [], "2026-11-01");
    expect([before.elapsed, before.through, before.revenue.budget]).toEqual([0, null, 0]);
    const after = compareWithActuals(plan, [{ date: "2026-11-13", revenue: 50, expenses: 10 }], "2026-12-25");
    expect([after.elapsed, after.through, after.revenue.actual, after.revenue.budget]).toEqual([4, "2026-11-13", 50, 400]);
    expect(after.revenue.pct).toBe(-87.5);
  });

  // A plan across a month end: 29 Nov – 2 Dec, 100 revenue and 40 expenses a day (net 60 a day)
  const across = planFrom({ name: "Month end", horizon: 30, scenarios: {}, daily: ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"].map((d) => day(d, 100, 40)), scenario: cases(400, 160), baseline: cases(440, 160) });

  test("FCS-B6 the What-if tab's months: targets per month, actuals to yesterday, the net result within 5% is on track", () => {
    const actual = [
      { date: "2026-11-29", revenue: 100, expenses: 40 },
      { date: "2026-11-30", revenue: 104, expenses: 40 }, // Nov net 124 vs 120: +3.3%, close
      { date: "2026-12-01", revenue: 150, expenses: 40 }, // Dec net 110 vs 60 to date: ahead
      { date: "2026-12-02", revenue: 999, expenses: 0 }, // today: not counted yet
    ];
    const [nov, dec] = monthsOf(across, actual, "2026-12-02");
    expect(nov).toMatchObject({ month: "2026-11", days: 2, recorded_days: 2, state: "ended", revenue_target: 200, expense_limit: 80, revenue_actual: 204, expenses_actual: 80, result: "close" });
    expect(dec).toMatchObject({ month: "2026-12", days: 2, recorded_days: 1, state: "in-progress", revenue_target: 200, revenue_target_to_date: 100, expense_limit_to_date: 40, revenue_actual: 150, result: "ahead" });
  });

  test("FCS-B7 a month falling short is behind; before the period starts nothing is compared", () => {
    const [nov] = monthsOf(across, [{ date: "2026-11-29", revenue: 60, expenses: 40 }], "2026-12-01");
    expect([nov.revenue_actual, nov.result]).toEqual([60, "behind"]);
    const before = monthsOf(across, [], "2026-11-29");
    expect(before.map((m) => [m.state, m.revenue_actual, m.result])).toEqual([
      ["not-started", null, null],
      ["not-started", null, null],
    ]);
  });

  test("FCS-B8 a budget is upcoming before its first day, active through its last, then ended", () => {
    expect(["2026-11-28", "2026-11-29", "2026-12-02", "2026-12-03"].map((today) => phaseOf("2026-11-29", "2026-12-02", today))).toEqual(["upcoming", "active", "active", "ended"]);
  });
});

test.describe("What-if warnings", () => {
  test("FCS-W1 the same finding for several cases is said once, naming the cases; anything unknown is kept", async () => {
    const { summariseWarnings } = await import("../../src/features/forecasting/warning-summary");
    const format = { money: (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`, day: (d: string) => `day ${d}` };
    const lines = summariseWarnings(
      [
        "Conservative (P10): cash runs out after 14 day(s).",
        "Conservative (P10): closing cash $-5,266.62 is below the safety buffer $0.00.",
        "Expected (P50): cash runs out after 14 day(s).",
        "Expected (P50): cash dips below the safety buffer on 2026-12-03 before recovering.",
        "Optimistic (P90): cash runs out after 14 day(s).",
        "Optimistic (P90): cash dips below the safety buffer on 2026-12-03 before recovering.",
        "Something new from the service.",
      ],
      format,
    );
    expect(lines).toEqual([
      "All three cases: cash runs out after 14 days.",
      "Expected and optimistic: cash dips below the safety buffer on day 2026-12-03, then recovers.",
      "Conservative: closing cash goes negative (-$5266.62).",
      "Something new from the service.",
    ]);
  });
});

test("FCS-W2 What-if amounts take up to 2 decimals and percentages start at 0.1", async () => {
  const { buildScenarios, initialForm } = await import("../../src/features/forecasting/scenario-model");
  const today = "2026-11-20";
  const form = initialForm("sales-drop", { today, goods_category_id: "cat-goods", branch_monthly_revenue: 3000, branch: "all", name: "Test" });
  expect(buildScenarios(form, today).errors).toEqual({});
  expect(buildScenarios({ ...form, drop: { ...form.drop, pct: "0.05" } }, today).errors).toEqual({ dropPct: "pct" });
  expect(buildScenarios({ ...form, drop: { ...form.drop, pct: "12.345" } }, today).errors).toEqual({ dropPct: "pct" });
  expect(buildScenarios({ ...form, drop: { ...form.drop, pct: "0.1" } }, today).errors).toEqual({});
  const branch = initialForm("new-branch", { today, goods_category_id: "cat-goods", branch_monthly_revenue: 3000, branch: "all", name: "Test" });
  expect(buildScenarios({ ...branch, newBranch: { ...branch.newBranch, setup: "100.555" } }, today).errors).toEqual({ setup: "amount" });
  expect(buildScenarios({ ...branch, newBranch: { ...branch.newBranch, setup: "99999999999999" } }, today).errors).toEqual({ setup: "amount" });
  expect(buildScenarios({ ...branch, newBranch: { ...branch.newBranch, setup: "1,250.50" } }, today).errors).toEqual({});
});

test("a week without income is named, so a collapse in the forecast is not read as a real slowdown", () => {
  // Seen live: no income after 18 Nov gave "-99.1% vs the last 30 days" with nothing saying why
  const history = [
    { date: "2026-11-17", amount: 820 },
    { date: "2026-11-18", amount: 410.5 },
    { date: "2026-11-24", amount: 0 },
  ];
  expect(lastIncome(history)).toEqual({ date: "2026-11-18", quiet_days: 6 });
  expect(lastIncome([...history, { date: "2026-11-25", amount: 0 }])).toEqual({ date: "2026-11-18", quiet_days: 7 });
  expect(lastIncome([{ date: "2026-11-24", amount: 12 }])).toEqual({ date: "2026-11-24", quiet_days: 0 });
  expect(lastIncome([{ date: "2026-11-24", amount: 0 }])).toBeNull();
  expect(lastIncome([])).toBeNull();
});
