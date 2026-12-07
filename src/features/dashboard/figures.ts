import { formatDayMonth, formatWhole, formatTime } from "@/lib/format";
import { formatMoney, usdToKhr } from "@/lib/money";
import type {
  DashboardAlertsData,
  DashboardExpensesByCategoryData,
  DashboardHealthComponent,
  DashboardHealthScoreData,
  DashboardIncomeSpendingData,
  DashboardKpisData,
  DashboardPayableReceivableCard,
  DashboardPayablesReceivablesData,
  DashboardRecentTransaction,
} from "@/lib/api/dashboard";
import type { Currency } from "@/lib/types/financial-accounts";

/** What the page shows: all branches added up, or one branch (an owner's pick, or a manager's own) */
export type Scope = { kind: "all" } | { kind: "branch"; branch_id: string };

export const ALL_BRANCHES: Scope = { kind: "all" };

// ---- Amounts -------------------------------------------------------------------------------------------------------

export type Amount = { usd: number; shown: number };

export const convert = (usd: number, currency: Currency, rate: number): number => (currency === "KHR" ? usdToKhr(usd, rate) : usd);
export const amountOf = (usd: number, currency: Currency, rate: number): Amount => ({ usd, shown: convert(usd, currency, rate) });

export type Rise = "good" | "bad";
export type ChangeView = {
  /** What shows, with no sign, to `digits` decimals: `12.4`; the arrow carries the direction */
  text: string;
  direction: "up" | "down" | "none";
  tone: "good" | "bad" | "neutral";
};

export function changeView(value: number, digits = 1, rise: Rise = "good"): ChangeView {
  const shown = Number(Math.abs(value).toFixed(digits));
  const text = shown.toFixed(digits);
  if (shown === 0) return { text, direction: "none", tone: "neutral" };
  const up = value > 0;
  const good = up === (rise === "good");
  return { text, direction: up ? "up" : "down", tone: good ? "good" : "bad" };
}

export type Band = "poor" | "fair" | "good";

export function healthBand(score: number): Band {
  if (score < 40) return "poor";
  if (score < 70) return "fair";
  return "good";
}

export type Greeting = "morning" | "afternoon" | "evening";

export function greetingAt(moment: string | number | Date = new Date()): Greeting {
  const hour = Number(formatTime(moment).slice(0, 2));
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

export type Measure = "income" | "spending";

export type ChartSeries = {
  measure: Measure;
  october: number[];
  september: (number | null)[];
  october_total: number | null;
  september_total: number | null;
  change: number | null;
  rise: Rise;
  ticks: number[];
};

const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8] as const;

export function axisTicks(max: number): number[] {
  if (!(max > 0)) return [0, 1, 2, 3, 4];
  for (let power = -2; power <= 12; power++) {
    for (const step of STEPS) {
      const size = Math.round(step * 10 ** power * 1e6) / 1e6;
      if (size * 4 >= max) return [0, 1, 2, 3, 4].map((n) => Math.round(size * n * 1e6) / 1e6);
    }
  }
  return [0, 1, 2, 3, 4];
}

export function compactMoney(amount: number, currency: Currency): string {
  const symbol = currency === "KHR" ? "៛" : "$";
  const abs = Math.abs(amount);
  const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
  let text: string;
  if (abs >= 1e6) text = `${trim(abs / 1e6)}M`;
  else if (abs >= 1e3) text = Number(trim(abs / 1e3)) >= 1000 ? "1M" : `${trim(abs / 1e3)}K`;
  else text = String(Math.round(abs));
  return `${amount < 0 ? "−" : ""}${symbol}${text}`;
}

export function wholeMoney(usd: number, currency: Currency, rate: number): string {
  return currency === "KHR" ? formatMoney(usdToKhr(usd, rate), "KHR") : `$${formatWhole(Math.round(usd))}`;
}

const DAY_MS = 86_400_000;
export const calendarDays = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export type Bucket = "overdue" | "within_7" | "not_due";
export function bucketOf(due: string, today: string): Bucket {
  const days = calendarDays(today, due);
  if (days < 0) return "overdue";
  return days <= 7 ? "within_7" : "not_due";
}

export type AttentionRow =
  | { kind: "overdue_invoices"; count: number; usd: number; oldest_days: number }
  | { kind: "overdue_invoice"; number: string; party: string; usd: number }
  | { kind: "overdue_bill"; number: string; party: string; usd: number }
  | { kind: "upcoming_invoice"; number: string; party: string; usd: number; days: number };

export const UPCOMING_THRESHOLD_USD = 1000;

export type AccountSplit = { available: boolean; count: number; total: number; not_due: number; within_7: number; overdue: number };

export type TransactionRow = {
  /** Stable for a branch and its row, for React and the tests */
  key: string;
  date: string;
  description: string;
  line: string;
  category: string;
  /** Signed, in its own currency */
  amount: number;
  currency: Currency;
  approx: string | null;
};

/** The approximate amount of a row in the selected currency: riel ÷ rate to the cent, or dollars × rate in whole riel */
export function approximately(row: { amount: number; currency: Currency }, selected: Currency, rate: number): string | null {
  if (row.currency === selected) return null;
  const abs = Math.abs(row.amount);
  if (selected === "KHR") return formatMoney(usdToKhr(abs, rate), "KHR");
  const cents = Math.floor((abs * 200 + rate) / (2 * rate));
  return formatMoney(cents / 100, "USD");
}

// ---- Everything a scope shows ------------------------------------------------------------------------------------------------------

export type ExpenseByCategoryItem = {
  business_category_id: string | null;
  category_name: string;
  amount: Amount;
  percentage: number;
};

export type DashboardFigures = {
  /** The cards show everything so far, not one month */
  allTime?: boolean;
  scope: Scope;
  currency: Currency;
  kpi: {
    revenue: { amount: Amount; change: number | null };
    expenses: { amount: Amount; change: number | null };
    net_profit: { amount: Amount; change: number | null };
    health: {
      score: number;
      hasScore?: boolean;
      band: Band;
      points: number | null;
      components?: DashboardHealthComponent[];
    };
  };
  chart: Record<
    Measure,
    ChartSeries & {
      october_amount: Amount | null;
      september_amount: Amount | null;
      periodLabels?: string[];
      rangeLabel?: string;
      /** One point per month (the chart is not per day) */
      monthly?: boolean;
      currentMonthName?: string;
      previousMonthName?: string;
    }
  >;
  attention: (AttentionRow & { amount: Amount })[];
  receivable: AccountSplit & { amounts: Record<"total" | "not_due" | "within_7" | "overdue", Amount> };
  payable: AccountSplit & { amounts: Record<"total" | "not_due" | "within_7" | "overdue", Amount> };
  transactions: TransactionRow[];
  expensesByCategory?: CategoryBreakdown;
  /** The same list for income, under the chart's Income tab */
  incomeByCategory?: CategoryBreakdown;
};

export type CategoryBreakdown = {
  month: string;
  total: Amount;
  categories: ExpenseByCategoryItem[];
};

function breakdownOf(data: DashboardExpensesByCategoryData | null | undefined, currency: Currency, rate: number): CategoryBreakdown | undefined {
  if (!data) return undefined;
  return {
    month: data.month,
    total: amountOf(data.total, currency, rate),
    categories: data.categories.map((cat) => ({
      business_category_id: cat.business_category_id,
      category_name: cat.category_name,
      amount: amountOf(cat.amount, currency, rate),
      percentage: cat.percentage,
    })),
  };
}

function withAmounts(split: AccountSplit, currency: Currency, rate: number) {
  return {
    ...split,
    amounts: {
      total: amountOf(split.total, currency, rate),
      not_due: amountOf(split.not_due, currency, rate),
      within_7: amountOf(split.within_7, currency, rate),
      overdue: amountOf(split.overdue, currency, rate),
    },
  };
}

function splitFromCard(card: DashboardPayableReceivableCard | null | undefined): AccountSplit {
  if (!card) return { available: false, count: 0, total: 0, not_due: 0, within_7: 0, overdue: 0 };
  const total = card.outstanding;
  const overdue = card.overdue;
  const within_7 = card.due_next7_days;
  const not_due = Math.max(0, Number((total - overdue - within_7).toFixed(2)));
  return {
    available: true,
    count: card.open_count,
    total,
    not_due,
    within_7,
    overdue,
  };
}

function liveAttentionRows(alerts: DashboardAlertsData): AttentionRow[] {
  const rows: AttentionRow[] = [];
  const overdueInv = alerts.overdue_invoices.rows;
  const overdueInvCount = alerts.overdue_invoices.count;
  if (overdueInvCount >= 2 && overdueInv.length > 0) {
    rows.push({
      kind: "overdue_invoices",
      count: overdueInvCount,
      usd: overdueInv.reduce((sum, r) => sum + r.balance_due, 0),
      oldest_days: Math.max(0, ...overdueInv.map((r) => r.days)),
    });
  } else {
    for (const r of overdueInv) {
      rows.push({
        kind: "overdue_invoice",
        number: r.number,
        party: r.counterparty,
        usd: r.balance_due,
      });
    }
  }
  for (const r of alerts.overdue_bills.rows) {
    rows.push({
      kind: "overdue_bill",
      number: r.number,
      party: r.counterparty,
      usd: r.balance_due,
    });
  }
  for (const r of alerts.upcoming_invoices.rows) {
    rows.push({
      kind: "upcoming_invoice",
      number: r.number,
      party: r.counterparty,
      usd: r.balance_due,
      days: r.days,
    });
  }
  return rows;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function monthNamesFromYm(ym: string | undefined | null): { current: string; previous: string } {
  const now = new Date();
  const [, mStr] = (ym ?? "").split("-");
  const monthIdx = mStr ? Number(mStr) - 1 : now.getMonth();
  const validIdx = monthIdx >= 0 && monthIdx <= 11 ? monthIdx : now.getMonth();
  const prevIdx = (validIdx + 11) % 12;
  return {
    current: MONTH_NAMES[validIdx],
    previous: MONTH_NAMES[prevIdx],
  };
}

export function liveDashboardFigures(params: {
  scope: Scope;
  currency: Currency;
  rate: number;
  kpis: DashboardKpisData;
  previousKpis: DashboardKpisData | null;
  incomeSpending: DashboardIncomeSpendingData;
  healthScore: DashboardHealthScoreData;
  expensesByCategory: DashboardExpensesByCategoryData;
  incomeByCategory?: DashboardExpensesByCategoryData | null;
  alerts: DashboardAlertsData;
  payablesReceivables: DashboardPayablesReceivablesData;
  recentTransactions: DashboardRecentTransaction[];
}): DashboardFigures {
  const {
    scope,
    currency,
    rate,
    kpis,
    incomeSpending,
    healthScore,
    expensesByCategory,
    incomeByCategory,
    alerts,
    payablesReceivables,
    recentTransactions,
  } = params;

  const rawScore = healthScore?.score;
  const hasScore = rawScore !== null && rawScore !== undefined;
  const scoreVal = hasScore ? rawScore : 0;
  const rawBand = healthScore?.band?.toLowerCase();
  const band: Band =
    rawBand === "poor" || rawBand === "fair" || rawBand === "good" ? rawBand : healthBand(scoreVal);

  const { current: currentMonthName, previous: previousMonthName } = monthNamesFromYm(kpis.month);
  const rawPoints = incomeSpending?.points ?? [];
  const firstPeriod = rawPoints[0]?.period;
  const lastPeriod = rawPoints[rawPoints.length - 1]?.period;
  const yearSuffix = lastPeriod ? lastPeriod.slice(0, 4) : String(new Date().getFullYear());
  const selectedRange =
    incomeSpending?.range === "LAST_6_MONTHS"
      ? "Last 6 months"
      : incomeSpending?.range === "LAST_12_MONTHS"
        ? "Last 12 months"
        : "Last 30 days";
  const monthly = incomeSpending?.range === "ALL_TIME" || incomeSpending?.range === "LAST_6_MONTHS" || incomeSpending?.range === "LAST_12_MONTHS";
  const rangeLabel = incomeSpending?.range === "ALL_TIME"
    ? "all time"
    : firstPeriod && lastPeriod
      ? `${formatDayMonth(firstPeriod)} – ${formatDayMonth(lastPeriod)} ${yearSuffix}`
      : selectedRange;

  const buildChart = (measure: Measure) => {
    const isIncome = measure === "income";
    const october_total = rawPoints.length > 0 ? rawPoints.reduce((sum, point) => sum + (isIncome ? point.income : point.spending), 0) : null;
    const change = null;
    const september_total = null;

    const october =
      rawPoints.length > 0
        ? rawPoints.map((p) => (isIncome ? p.income : p.spending))
        : [];
    const september = october.map(() => null);
    const periodLabels =
      rawPoints.length > 0 ? rawPoints.map((p) => formatDayMonth(p.period)) : undefined;
    const maxVal = Math.max(0, ...october);

    return {
      measure,
      october,
      september,
      october_total,
      september_total,
      change,
      rise: (isIncome ? "good" : "bad") as Rise,
      ticks: axisTicks(maxVal),
      october_amount: october_total === null ? null : amountOf(october_total, currency, rate),
      september_amount: september_total === null ? null : amountOf(september_total, currency, rate),
      periodLabels,
      rangeLabel,
      monthly,
      currentMonthName,
      previousMonthName,
    };
  };

  const txRows: TransactionRow[] = (recentTransactions ?? []).map((tx) => {
    const isExpense = tx.transaction_type === "EXPENSE";
    const signedAmount = isExpense ? -Math.abs(tx.original_amount) : Math.abs(tx.original_amount);
    const txCurrency: Currency = tx.original_currency === "KHR" ? "KHR" : "USD";
    return {
      key: tx.transaction_id,
      date: tx.transaction_date,
      description: tx.description || tx.counterparty_name || "Description unavailable",
      line: [tx.counterparty_name, tx.account_name].filter(Boolean).join(" · ") || tx.account_name || "",
      category: tx.is_uncategorized || !tx.category_name ? "Uncategorised" : tx.category_name,
      amount: signedAmount,
      currency: txCurrency,
      approx: approximately({ amount: signedAmount, currency: txCurrency }, currency, rate),
    };
  });

  return {
    scope,
    currency,
    allTime: kpis.all_time === true,
    kpi: {
      revenue: { amount: amountOf(kpis.revenue, currency, rate), change: kpis.revenue_change_percent },
      expenses: { amount: amountOf(kpis.expenses, currency, rate), change: kpis.expenses_change_percent },
      net_profit: { amount: amountOf(kpis.net_profit, currency, rate), change: kpis.net_profit_change_percent },
      health: {
        score: scoreVal,
        hasScore,
        band,
        points: null,
        components: healthScore?.components ?? [],
      },
    },
    chart: {
      income: buildChart("income"),
      spending: buildChart("spending"),
    },
    attention: liveAttentionRows(alerts).map((row) => ({ ...row, amount: amountOf(row.usd, currency, rate) })),
    receivable: withAmounts(splitFromCard(payablesReceivables?.receivables), currency, rate),
    payable: withAmounts(splitFromCard(payablesReceivables?.payables), currency, rate),
    transactions: txRows,
    expensesByCategory: breakdownOf(expensesByCategory, currency, rate),
    incomeByCategory: breakdownOf(incomeByCategory, currency, rate),
  };
}
