import { textFor } from "../ai-text";
import { checksFor, orderedChecks } from "../checks";
import { lineOf } from "../check-lines";
import { exportDialog as t, fill, pl, report as r, summary as s } from "../content";
import { daysIn, kpiChanges, margin, monthName, monthShort, monthYear, previousMonth } from "../figures";
import { stampOf, type Version } from "../report-rows";
import { cashPosition, dailyFor, monthFigures, openItems, scopeName } from "../report-data";
import { ALL_SCOPE, type CashMonth } from "../types";
import { pdfAmount, type PdfCurrency, type PdfModel, type PdfSections } from "./document";

export const ALL_SECTIONS: PdfSections = { summary: true, charts: true, cash: true, receivables: true, insights: true };

const GROUPS = { key: "Key changes", issue: "Issues needing attention", action: "Recommended actions" } as const;

export function buildPdfModel({
  business,
  rate,
  ownerName,
  version,
  currency,
  sections,
  locked,
}: {
  business: string;
  rate: number;
  ownerName: string;
  version: Version;
  currency: PdfCurrency;
  sections: PdfSections;
  locked: boolean;
}): PdfModel {
  const { month, scope } = version;
  const all = scope === ALL_SCOPE;
  const scopeLabel = scopeName(scope);
  const figures = monthFigures[scope][month];
  const changes = kpiChanges(scope, month);
  const before = monthName(previousMonth(month));
  const text = textFor(scope, month, version.variant);
  const cash = cashPosition[scope][month as CashMonth];
  const open = openItems[scope][month as CashMonth];
  const stamp = stampOf(version.generated_at);
  const monthText = monthName(month);
  const rateText = rate.toLocaleString("en-US");
  const signed = (value: number | null, unit: string) => value === null ? "Unavailable" : `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(Math.round(value * 10) / 10).toFixed(1)}${unit}`;

  const set = checksFor(month, scope, version.included);
  const lines = orderedChecks(set).map((check) => ({ check, line: lineOf(check, month, scope, ownerName) }));

  return {
    business,
    scopeLabel,
    currency,
    rate,
    title: fill(r.title, { month: monthText, year: monthYear(month) }),
    incomplete: version.status === "INCOMPLETE",
    generated: `${stamp.date}, ${stamp.time}`,
    missing: version.missing,
    sections,
    kpis: [
      { label: s.revenue, usd: figures.revenue, text: null, change: `${signed(changes?.revenue ?? null, "%")} ${fill(s.vsMonth, { month: before })}` },
      { label: s.expenses, usd: figures.expenses, text: null, change: `${signed(changes?.expenses ?? null, "%")} ${fill(s.vsMonth, { month: before })}` },
      { label: s.netProfit, usd: figures.net_profit, text: null, change: `${signed(changes?.net_profit ?? null, "%")} ${fill(s.vsMonth, { month: before })}` },
      { label: s.margin, usd: null, text: `${margin(figures).toFixed(1)}%`, change: `${signed(changes?.margin ?? null, "")} ${fill(s.pointsVsMonth, { month: before })}` },
    ],
    summary: { changed: text.changed, why: text.why, next: text.next, source: text.source, values: text.values },
    months: Object.entries(monthFigures[scope])
      .filter((entry): entry is [string, { revenue: number; expenses: number; net_profit: number }] => Boolean(entry[1]))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([entry, values]) => ({ label: monthShort(entry), revenue: values.revenue, expenses: values.expenses })),
    monthsTitle: `Revenue and expenses · ${all ? "all branches" : scopeLabel}`,
    daily: dailyFor(scope, month),
    dailyTitle: `${s.daily}, 1–${daysIn(month)} ${monthShort(month)} ${monthYear(month)} · ${all ? "all branches" : scopeLabel}`,
    cash: {
      title: s.cash,
      closing: cash.closing,
      opening: cash.opening,
      inflows: cash.inflows,
      outflows: cash.outflows,
      accounts: [],
      total: 0,
      totalLine: "Per-account balances and reconciliation statuses are unavailable from the monthly report API.",
      note: locked ? fill(pl.notesBranch, { exchange_rate: rateText, branch: scopeLabel }) : fill(pl.notesAll, { exchange_rate: rateText, month: monthText }),
    },
    receivables: { receivables: open.receivables, receivablesOverdue: open.receivables_overdue, payables: open.payables, payablesOverdue: open.payables_overdue, note: s.overdueNote },
    insights: text.insights.map((insight) => ({ group: GROUPS[insight.group], title: insight.title, text: insight.text, source: insight.source, values: insight.values })),
    completeness: {
      status: version.status === "COMPLETE" ? r.complete : r.incomplete,
      checks: fill("{passed} of {total}", { passed: set.passed, total: set.total }) + (set.failed > 0 ? ` · ${set.failed} missing ${set.failed === 1 ? "item" : "items"}` : ""),
      missing: lines.filter(({ check }) => !check.passed).map(({ line }) => ({ title: line.title, text: line.text })),
      passed: lines.filter(({ check }) => check.passed).map(({ line }) => ({ title: line.title, text: line.text })),
    },
  };
}

export const khrNote = (rate: number) => fill(t.khrNote, { exchange_rate: rate.toLocaleString("en-US") });

/** Re-exported so a test can format one figure as the file does */
export { pdfAmount };
