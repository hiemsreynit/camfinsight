import { formatMoney, usdToKhr } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { figuresForMonth } from "./report-data";
import type { Changes, Figures, PriorMonth, ReportMonth, ScopeKey } from "./types";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export const isReportMonth = (value: string | null | undefined): value is ReportMonth => Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
export const currentReportMonth = () => new Date().toISOString().slice(0, 7);

const monthIndex = (month: PriorMonth) => Number(month.slice(5, 7)) - 1;
export const monthName = (month: PriorMonth) => MONTH_NAMES[monthIndex(month)];
export const monthShort = (month: PriorMonth) => MONTH_SHORT[monthIndex(month)];
export const monthYear = (month: PriorMonth) => Number(month.slice(0, 4));
const shiftMonth = (month: string, delta: number) => {
  const date = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
};
export const previousMonth = (month: ReportMonth): PriorMonth => shiftMonth(month, -1);
export const nextMonth = (month: ReportMonth): ReportMonth | null => shiftMonth(month, 1);
/** Days in the month, for the period "1–31 Oct 2026" */
export const daysIn = (month: ReportMonth) => new Date(Date.UTC(monthYear(month), monthIndex(month) + 1, 0)).getUTCDate();

const round1 = (value: number) => Math.round(value * 10) / 10;

export const margin = ({ revenue, net_profit }: Pick<Figures, "revenue" | "net_profit">): number =>
  revenue === 0 ? 0 : round1((net_profit / revenue) * 100);

export function percentChange(now: number, before: number): number | null {
  if (before === 0) return null;
  return round1(((now - before) / Math.abs(before)) * 100);
}

export function kpiChanges(scope: ScopeKey, month: ReportMonth): Changes | null {
  const now = figuresForMonth(scope, month);
  const prev = figuresForMonth(scope, previousMonth(month));
  if (!now || !prev) return null;
  const nowMargin = now.revenue === 0 ? 0 : now.net_profit / now.revenue;
  const prevMargin = prev.revenue === 0 ? 0 : prev.net_profit / prev.revenue;
  return {
    revenue: percentChange(now.revenue, prev.revenue),
    expenses: percentChange(now.expenses, prev.expenses),
    net_profit: percentChange(now.net_profit, prev.net_profit),
    // The points are taken from the unrounded margins, as Table 3 does: 29.3% and 28.3% give +1.1, not +1.0
    margin: round1((nowMargin - prevMargin) * 100),
  };
}

export const plChange = (now: number, before: number) => ({ change: now - before, percent: percentChange(now, before) });

export const isZeroChange = (value: number) => Math.abs(round1(value)) === 0;

// ---- Axis ticks and compact money -------------------------------------------------------------------------
const STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];

/** Five ticks from zero to a rounded maximum that covers `max`. */
export function axisTicks(max: number, intervals = 4): number[] {
  if (max <= 0) return Array.from({ length: intervals + 1 }, (_, index) => index);
  const raw = max / intervals;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = (STEPS.find((candidate) => candidate * power >= raw - 1e-9) ?? 10) * power;
  return Array.from({ length: intervals + 1 }, (_, index) => Math.round(step * index * 100) / 100);
}

export function compactMoney(usd: number, currency: Currency, rate: number): string {
  const value = currency === "KHR" ? usdToKhr(usd, rate) : usd;
  const symbol = currency === "KHR" ? "៛" : "$";
  const abs = Math.abs(value);
  const trim = (n: number) => String(Math.round(n * 10) / 10).replace(/\.0$/, "");
  const sign = value < 0 ? "−" : "";
  if (abs >= 1e9) return `${sign}${symbol}${trim(abs / 1e9)}B`;
  if (abs >= 1e6) return `${sign}${symbol}${trim(abs / 1e6)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${trim(abs / 1e3)}K`;
  return `${sign}${symbol}${trim(abs)}`;
}

export const khrOf = (usd: number, rate: number) => usdToKhr(usd, rate);

export const amountText = (usd: number | null | undefined, currency: Currency, rate: number, { symbol = true }: { symbol?: boolean } = {}): string =>
  usd === null || usd === undefined ? formatMoney(null) : currency === "KHR" ? formatMoney(usdToKhr(usd, rate), "KHR", { symbol }) : formatMoney(usd, "USD", { symbol });

/** A whole-dollar figure as the cards of the Overview show it */
export const wholeAmountText = (usd: number, currency: Currency, rate: number): string =>
  currency === "KHR" ? formatMoney(usdToKhr(usd, rate), "KHR") : `$${Math.round(usd).toLocaleString("en-US")}`;
