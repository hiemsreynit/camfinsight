import "server-only";

import type { DemoDb } from "../../core/store";
import { DAY_MS, dateAgo, monthKey, rng, round2 } from "../../core/util";

/**
 * Every figure of this domain comes from `db.core.monthly`: monthly totals for the dashboard, the same totals spread
 * over days for the daily charts, and a trend + seasonality model of them for the forecasts and budgets.
 */

export type DayFigure = { date: string; income: number; expense: number };

/** Monday-first weekday weights: weekends sell more */
const WEEKDAY = [0.93, 0.95, 0.97, 1.0, 1.06, 1.12, 0.97];
const WEEKDAY_MEAN = WEEKDAY.reduce((s, w) => s + w, 0) / 7;

export const today = () => dateAgo(0);

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

export const daysInMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export function previousMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** Months between two `YYYY-MM` keys (positive when `b` is later) */
const monthDiff = (a: string, b: string) => {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
};

/** The branches a scope adds up: one branch, or every branch with figures */
export function scopeBranches(db: DemoDb, branchId: string | null): string[] {
  if (branchId) return [branchId];
  return [...new Set(db.core.monthly.map((m) => m.branch_id))];
}

export type MonthTotal = { month: string; income: number; expense: number };

/** Income and spending of a month for the scope; zeros for a month with no figures */
export function monthTotal(db: DemoDb, branchId: string | null, month: string): MonthTotal {
  const branches = scopeBranches(db, branchId);
  let income = 0;
  let expense = 0;
  for (const m of db.core.monthly) {
    if (m.month !== month || !branches.includes(m.branch_id)) continue;
    income += m.income;
    expense += m.expense;
  }
  return { month, income: round2(income), expense: round2(expense) };
}

/** Every month with figures, oldest first */
export const months = (db: DemoDb) => [...new Set(db.core.monthly.map((m) => m.month))].sort();

/** A month's figures of one branch spread over its days (up to today for the current month), adding up exactly */
function branchDays(db: DemoDb, branchId: string, month: string): DayFigure[] {
  const figure = db.core.monthly.find((m) => m.month === month && m.branch_id === branchId);
  if (!figure) return [];
  const isCurrent = month === monthKey(0);
  const last = isCurrent ? Number(today().slice(8, 10)) : daysInMonth(month);
  const r = rng(`insights-days:${month}:${branchId}`);
  const dates = Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
  const incomeW = dates.map((d) => WEEKDAY[weekdayOf(d)] * r.float(0.82, 1.18));
  // Spending is lumpier: rent at the start of the month, salaries at the end
  const expenseW = dates.map((d, i) => {
    const day = i + 1;
    const lump = day === 1 ? 4 : day === daysInMonth(month) ? 4.5 : 1;
    return lump * r.float(0.45, 1.55);
  });
  const spread = (total: number, weights: number[]) => {
    const sum = weights.reduce((s, w) => s + w, 0) || 1;
    const out = weights.map((w) => round2((total * w) / sum));
    const drift = round2(total - out.reduce((s, v) => s + v, 0));
    if (out.length) out[out.length - 1] = round2(out[out.length - 1] + drift);
    return out;
  };
  const income = spread(figure.income, incomeW);
  const expense = spread(figure.expense, expenseW);
  return dates.map((date, i) => ({ date, income: income[i], expense: expense[i] }));
}

/** A month's daily figures for the scope */
export function monthDays(db: DemoDb, branchId: string | null, month: string): DayFigure[] {
  const byDate = new Map<string, DayFigure>();
  for (const b of scopeBranches(db, branchId)) {
    for (const d of branchDays(db, b, month)) {
      const row = byDate.get(d.date) ?? { date: d.date, income: 0, expense: 0 };
      row.income = round2(row.income + d.income);
      row.expense = round2(row.expense + d.expense);
      byDate.set(d.date, row);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Daily figures for the scope between two days, both included (zero where nothing is recorded) */
export function daysBetweenFigures(db: DemoDb, branchId: string | null, from: string, to: string): DayFigure[] {
  const byDate = new Map<string, DayFigure>();
  for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) {
    for (const d of monthDays(db, branchId, m)) byDate.set(d.date, d);
  }
  const out: DayFigure[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(byDate.get(d) ?? { date: d, income: 0, expense: 0 });
  return out;
}

function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

// ---- Trend + seasonality ------------------------------------------------------------------------------------------

/** Cambodian public holidays (fixed dates) and how they move a mini-mart's sales */
const HOLIDAYS: Record<string, { name: string; factor: number }> = {
  "01-01": { name: "International New Year Day", factor: 1.12 },
  "01-07": { name: "Victory over Genocide Day", factor: 1.05 },
  "03-08": { name: "International Women's Day", factor: 1.04 },
  "04-14": { name: "Khmer New Year", factor: 0.78 },
  "04-15": { name: "Khmer New Year", factor: 0.72 },
  "04-16": { name: "Khmer New Year", factor: 0.8 },
  "05-01": { name: "International Labour Day", factor: 1.06 },
  "05-14": { name: "King's Birthday", factor: 1.05 },
  "06-18": { name: "Queen Mother's Birthday", factor: 1.03 },
  "09-24": { name: "Constitution Day", factor: 1.04 },
  "10-29": { name: "Coronation Day", factor: 1.04 },
  "11-09": { name: "Independence Day", factor: 1.1 },
};

export const holidayOf = (day: string) => HOLIDAYS[day.slice(5)] ?? null;

export type Model = {
  /** Monthly income on the trend line at month index x (0 = the oldest complete month) */
  trend: (x: number) => number;
  /** Seasonal index per calendar month (1-12) */
  season: Record<number, number>;
  /** Spending as a share of income, recently */
  expenseRatio: number;
  origin: string;
  /** Monthly growth of the trend, as a share */
  growth: number;
};

/** A least-squares trend through the complete months, and each calendar month's distance from it */
export function buildModel(db: DemoDb, branchId: string | null): Model {
  const current = monthKey(0);
  const complete = months(db).filter((m) => m < current).map((m) => monthTotal(db, branchId, m));
  const origin = complete[0]?.month ?? current;
  const n = complete.length;
  const xs = complete.map((m) => monthDiff(origin, m.month));
  const ys = complete.map((m) => m.income);
  const mx = xs.reduce((s, v) => s + v, 0) / Math.max(n, 1);
  const my = ys.reduce((s, v) => s + v, 0) / Math.max(n, 1);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = den ? num / den : 0;
  const intercept = my - slope * mx;
  const trend = (x: number) => Math.max(0, intercept + slope * x);
  const sums: Record<number, { sum: number; count: number }> = {};
  for (let i = 0; i < n; i++) {
    const t = trend(xs[i]);
    if (!t) continue;
    const cal = Number(complete[i].month.slice(5, 7));
    const s = (sums[cal] ??= { sum: 0, count: 0 });
    s.sum += ys[i] / t;
    s.count += 1;
  }
  const season: Record<number, number> = {};
  for (let c = 1; c <= 12; c++) season[c] = sums[c] ? sums[c].sum / sums[c].count : 1;
  const recent = complete.slice(-3);
  const inc = recent.reduce((s, m) => s + m.income, 0);
  const exp = recent.reduce((s, m) => s + m.expense, 0);
  return { trend, season, expenseRatio: inc ? exp / inc : 0.78, origin, growth: my ? slope / my : 0 };
}

/** The model's expected income for one day (before any calibration) */
export function expectedIncome(model: Model, day: string): number {
  const month = day.slice(0, 7);
  const x = monthDiff(model.origin, month);
  const monthly = model.trend(x) * (model.season[Number(month.slice(5, 7))] ?? 1);
  const holiday = holidayOf(day);
  return (monthly / daysInMonth(month)) * (WEEKDAY[weekdayOf(day)] / WEEKDAY_MEAN) * (holiday?.factor ?? 1);
}

/** Relative spread of a forecast `k` days ahead (wider further out); P10/P90 sit 1.28 spreads from P50 */
export const spreadAt = (k: number) => Math.min(0.38, 0.08 + 0.035 * Math.sqrt(Math.max(k, 0) / 7));
export const Z90 = 1.2816;
