/**
 * Pure forecasting helpers, shared by the server actions and the screens (no I/O, so they're unit-tested in
 * e2e/forecasting/logic.spec.ts). Days are Phnom Penh calendar days as YYYY-MM-DD.
 */

export type DailyPoint = { date: string; amount: number };

/** A posted income or expense, reduced to what the forecast needs (USD) */
export type Movement = {
  date: string;
  type: "INCOME" | "EXPENSE";
  amount: number;
  branch_id: string | null;
  category_id: string | null;
};

/** One forecast day from the AI service (USD) */
export type ForecastDay = { date: string; p10: number; p50: number; p90: number; holiday: string | null };

/** The AI service needs two full weeks of history so the weekly sales cycle is visible */
export const MIN_HISTORY_DAYS = 14;
/** Expenses for the what-if are averaged over this window: recent costs, not the whole history */
export const RECENT_DAYS = 90;
export const HORIZONS = [30, 60, 90] as const;
export const DEFAULT_HORIZON = 30;
export const MIN_HORIZON = 7;
export const MAX_HORIZON = 365;

const DAY_MS = 86_400_000;
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function addDays(day: string, n: number): string {
  return new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Days from `start` to `end`, both included */
export const daysBetween = (start: string, end: string) => Math.round((utc(end) - utc(start)) / DAY_MS) + 1;

/** Monday 0 … Sunday 6 */
export const weekdayOf = (day: string) => (new Date(utc(day)).getUTCDay() + 6) % 7;

/**
 * Daily revenue for a scope (all branches, or one), ending yesterday: today isn't over, so it is forecast rather
 * than counted as a weak day. Yesterday is always present (zero if nothing was sold), so the forecast starts today.
 */
export function dailyRevenue(movements: readonly Movement[], today: string, branch_id: string | null = null): DailyPoint[] {
  const yesterday = addDays(today, -1);
  const byDay = new Map<string, number>();
  for (const m of movements) {
    if (m.type !== "INCOME" || m.date > yesterday) continue;
    if (branch_id !== null && m.branch_id !== branch_id) continue;
    byDay.set(m.date, (byDay.get(m.date) ?? 0) + m.amount);
  }
  if (byDay.size === 0) return [];
  if (!byDay.has(yesterday)) byDay.set(yesterday, 0);
  return [...byDay.entries()].map(([date, amount]) => ({ date, amount: round2(amount) })).sort((a, b) => a.date.localeCompare(b.date));
}

/** Calendar days the history covers, first to last day included (the AI service fills the gaps with zero) */
export const historyDays = (points: readonly DailyPoint[]) => (points.length === 0 ? 0 : daysBetween(points[0].date, points.at(-1)!.date));

/** A week without income reads as missing records, not as a real slowdown */
export const QUIET_DAYS_WARNING = 7;

/**
 * The last day with recorded income, and how many days have passed since (up to yesterday, the last day counted).
 * Seen live: no income recorded after 18 Nov gave "−99% vs the last 30 days" with nothing saying why.
 */
export function lastIncome(points: readonly DailyPoint[]): { date: string; quiet_days: number } | null {
  const last = [...points].reverse().find((p) => p.amount > 0);
  if (!last || points.length === 0) return null;
  return { date: last.date, quiet_days: daysBetween(last.date, points.at(-1)!.date) - 1 };
}

/** Revenue between two days, both included */
export function revenueBetween(points: readonly DailyPoint[], from: string, to: string): number {
  return round2(points.reduce((sum, p) => (p.date >= from && p.date <= to ? sum + p.amount : sum), 0));
}

export type RecentCosts = {
  /** Days the window covers (fewer than RECENT_DAYS for a young business) */
  days: number;
  revenue: number;
  expenses: number;
  /** Expenses per category over the window */
  by_category: Record<string, number>;
};

/**
 * Revenue and expenses over the last RECENT_DAYS (up to yesterday), for one branch or all. A young business's window
 * starts at its first movement, so a 40-day-old business isn't averaged over 90 days.
 */
export function recentCosts(movements: readonly Movement[], today: string, branch_id: string | null = null): RecentCosts {
  const to = addDays(today, -1);
  let from = addDays(today, -RECENT_DAYS);
  const scoped = movements.filter((m) => (branch_id === null || m.branch_id === branch_id) && m.date <= to);
  const first = scoped.reduce<string | null>((min, m) => (min === null || m.date < min ? m.date : min), null);
  if (first !== null && first > from) from = first;
  let revenue = 0;
  let expenses = 0;
  const by_category: Record<string, number> = {};
  for (const m of scoped) {
    if (m.date < from) continue;
    if (m.type === "INCOME") revenue += m.amount;
    else {
      expenses += m.amount;
      if (m.category_id) by_category[m.category_id] = round2((by_category[m.category_id] ?? 0) + m.amount);
    }
  }
  return { days: first === null ? 0 : Math.max(daysBetween(from, to), 1), revenue: round2(revenue), expenses: round2(expenses), by_category };
}

/** Per 30 days, from a total over `days` */
export const perMonth = (total: number, days: number) => (days > 0 ? round2((total / days) * 30) : 0);

/**
 * The what-if model's cost of goods: the chosen supplier category's share of revenue (0–100). The rest of the
 * expenses are the monthly operating costs, so nothing is counted twice.
 */
export function costSplit(costs: RecentCosts, goods_category_id: string | null) {
  const goods = goods_category_id ? (costs.by_category[goods_category_id] ?? 0) : 0;
  const cost_of_goods_pct = costs.revenue > 0 ? Math.min(100, round2((goods / costs.revenue) * 100)) : 0;
  return { cost_of_goods_pct, monthly_operating_expenses: perMonth(Math.max(costs.expenses - goods, 0), costs.days) };
}

const GOODS_WORDS = /inventor|stock|restock|goods|purchas|supplier|supplies|ingredient|wholesale|cost of/i;

/** The expense category that most looks like buying goods (by name, then by spending); null if none was used */
export function defaultGoodsCategory(categories: readonly { id: string; name: string }[], spend: Record<string, number>): string | null {
  const used = categories.filter((c) => (spend[c.id] ?? 0) > 0);
  const byName = used.filter((c) => GOODS_WORDS.test(c.name)).sort((a, b) => (spend[b.id] ?? 0) - (spend[a.id] ?? 0));
  return byName[0]?.id ?? null;
}

/** A custom range as a horizon: days from today to `to` (both included), or null when out of 7 days–12 months */
export function horizonTo(today: string, to: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || Number.isNaN(utc(to))) return null;
  const days = daysBetween(today, to);
  return days >= MIN_HORIZON && days <= MAX_HORIZON ? days : null;
}

export type Totals = { p10: number; p50: number; p90: number };

export function totalsOf(days: readonly ForecastDay[]): Totals {
  return {
    p10: round2(days.reduce((s, d) => s + d.p10, 0)),
    p50: round2(days.reduce((s, d) => s + d.p50, 0)),
    p90: round2(days.reduce((s, d) => s + d.p90, 0)),
  };
}

export type WeekPoint = {
  /** First day of the 7-day block */
  start: string;
  recorded: number | null;
  expected: number | null;
  band: [number, number] | null;
};

/**
 * Weekly revenue for the chart: 7-day blocks counted back from the forecast's first day (recorded) and forward from
 * it (expected, with the likely range). Blocks never straddle the line between recorded and forecast, and a last
 * forecast block shorter than 7 days is left out rather than drawn as a false dip. The last recorded week also
 * carries the expected line, so the two lines meet.
 */
export function weeklyChart(history: readonly DailyPoint[], forecast: readonly ForecastDay[], weeks_back = 12): WeekPoint[] {
  if (forecast.length === 0) return [];
  const start = forecast[0].date;
  const points: WeekPoint[] = [];
  for (let w = weeks_back; w >= 1; w--) {
    const from = addDays(start, -7 * w);
    const to = addDays(from, 6);
    if (history.length === 0 || to < history[0].date) continue;
    points.push({ start: from, recorded: revenueBetween(history, from, to), expected: null, band: null });
  }
  const last = points.at(-1);
  if (last && last.recorded !== null) last.expected = last.recorded;
  for (let i = 0; i + 7 <= forecast.length; i += 7) {
    const t = totalsOf(forecast.slice(i, i + 7));
    points.push({ start: forecast[i].date, recorded: null, expected: t.p50, band: [t.p10, t.p90] });
  }
  return points;
}

/** The forecast week with the highest expected revenue */
export function peakWeek(points: readonly WeekPoint[]): WeekPoint | null {
  return points.filter((p) => p.recorded === null && p.expected !== null).reduce<WeekPoint | null>((best, p) => (best === null || p.expected! > best.expected! ? p : best), null);
}

export type MonthTotal = Totals & { month: string; first: string; last: string; days: number };

/** Forecast totals per calendar month, with the days each month covers (the first and last can be partial) */
export function monthlyTotals(forecast: readonly ForecastDay[]): MonthTotal[] {
  const months = new Map<string, ForecastDay[]>();
  for (const d of forecast) {
    const key = d.date.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), d]);
  }
  return [...months.entries()].map(([month, days]) => ({ month, first: days[0].date, last: days.at(-1)!.date, days: days.length, ...totalsOf(days) }));
}

/**
 * The weekdays that sell clearly more than the others over the last 8 weeks (at least 10% above the average day),
 * best first; empty when sales are even across the week or there is too little history.
 */
export function strongWeekdays(history: readonly DailyPoint[]): number[] {
  if (history.length === 0) return [];
  const to = history.at(-1)!.date;
  const from = addDays(to, -55);
  if (history[0].date > addDays(from, 13)) return [];
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const w = weekdayOf(day);
    sums[w] += history.find((p) => p.date === day)?.amount ?? 0;
    counts[w] += 1;
  }
  const avg = sums.map((s, i) => (counts[i] ? s / counts[i] : 0));
  const overall = avg.reduce((a, b) => a + b, 0) / 7;
  if (overall <= 0) return [];
  return avg
    .map((value, weekday) => ({ value, weekday }))
    .filter((d) => d.value >= overall * 1.1)
    .sort((a, b) => b.value - a.value)
    .slice(0, 2)
    .map((d) => d.weekday);
}

/** Public holidays in the forecast, once each, in date order */
export function holidaysIn(forecast: readonly ForecastDay[]): { name: string; date: string }[] {
  const seen = new Set<string>();
  const out: { name: string; date: string }[] = [];
  for (const d of forecast) {
    if (!d.holiday || seen.has(d.holiday)) continue;
    seen.add(d.holiday);
    out.push({ name: d.holiday, date: d.date });
  }
  return out;
}

/** "Steady", "growth" or "decline" from the AI's projected change versus recent revenue (within ±2% is steady) */
export const trendOf = (growth_pct: number): "steady" | "growth" | "decline" => (Math.abs(growth_pct) < 2 ? "steady" : growth_pct > 0 ? "growth" : "decline");

/** Days from today to a date (0 = today; never negative) */
export const daysFromToday = (today: string, day: string) => Math.max(0, daysBetween(today, day) - 1);
