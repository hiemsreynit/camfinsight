"use client";

import { useState } from "react";
import { PercentIcon, PiggyBankIcon, ReceiptTextIcon, ShieldCheckIcon, ThumbsDownIcon, ThumbsUpIcon, TrendingUpIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { renderText, textFor } from "./ai-text";
import { ChangeChip } from "./change-chip";
import { fill, summary as t } from "./content";
import { InsightsCard, SummaryLower } from "./summary-lower";
import { daysIn, kpiChanges, margin, monthName, monthShort, monthYear, previousMonth } from "./figures";
import type { Version } from "./report-rows";
import { cashPosition, monthFigures, openItems, scopeName } from "./report-data";
import { ALL_SCOPE, type CashMonth } from "./types";
import type { ReportTab } from "./report-header";
import type { Reports } from "./use-reports";

export function SummaryTab({ reports, version, onTab, onReview }: { reports: Reports; version: Version; onTab: (tab: ReportTab) => void; onReview: () => void }) {
  const [thumb, setThumb] = useState<"up" | "down" | null>(null);
  const { currency, rate, money } = reports;
  const { month, scope } = version;
  const figures = monthFigures[scope][month];
  if (!version.details_loaded || !figures) return <section role="status" className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Detailed report values are unavailable until the monthly report API returns the report detail.</section>;
  const before = previousMonth(month);
  const changes = kpiChanges(scope, month);
  const text = textFor(scope, month, version.variant);
  const scopeText = scope === ALL_SCOPE ? "all branches" : scopeName(scope);
  const period = `1–${daysIn(month)} ${monthShort(month)} ${monthYear(month)}`;
  const cash = cashPosition[scope][month as CashMonth];
  const open = openItems[scope][month as CashMonth];
  const vs = monthName(before);

  const comparison = (value: number | null | undefined, higherIsBetter = true, suffix = "%") => value === null || value === undefined
    ? <span className="text-xs text-muted-foreground">Comparison unavailable</span>
    : <ChangeChip value={value} higherIsBetter={higherIsBetter} suffix={suffix} />;
  const cards = [
    { id: "revenue", label: t.revenue, value: money(figures.revenue), icon: <TrendingUpIcon />, unit: currency, change: comparison(changes?.revenue), note: fill(t.vsMonth, { month: vs }) },
    { id: "expenses", label: t.expenses, value: money(figures.expenses), icon: <ReceiptTextIcon />, unit: currency, change: comparison(changes?.expenses, false), note: fill(t.vsMonth, { month: vs }) },
    { id: "net", label: t.netProfit, value: money(figures.net_profit), icon: <PiggyBankIcon />, unit: currency, change: comparison(changes?.net_profit), note: fill(t.vsMonth, { month: vs }) },
    { id: "margin", label: t.margin, value: `${margin(figures).toFixed(1)}%`, icon: <PercentIcon />, unit: undefined, change: comparison(changes?.margin, true, ""), note: fill(t.pointsVsMonth, { month: vs }) },
  ];

  const sections = (
    [
      [t.whatChanged, text.changed],
      [t.why, text.why],
      [t.whatNext, text.next],
    ] as const
  ).filter(([, body]) => body.trim() !== "");

  return (
    <div data-slot="summary-tab" className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <KpiCard key={card.id} label={card.label} value={card.value} unit={card.unit} icon={card.icon}>
            {card.change}
            <span>{card.note}</span>
          </KpiCard>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <section data-slot="summary-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold">{t.summary}</h2>
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">{t.aiWritten}</span>
                </div>
                {/* Nothing to rate when the AI wrote nothing */}
                {sections.length === 0 ? null : <div className="flex gap-1">
                  <Button type="button" variant="ghost" size="icon" className={cn("size-10", thumb === "up" && "bg-accent text-accent-foreground")} aria-pressed={thumb === "up"} aria-label={t.helpful} onClick={() => setThumb(thumb === "up" ? null : "up")}>
                    <ThumbsUpIcon aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className={cn("size-10", thumb === "down" && "bg-accent text-accent-foreground")} aria-pressed={thumb === "down"} aria-label={t.notHelpful} onClick={() => setThumb(thumb === "down" ? null : "down")}>
                    <ThumbsDownIcon aria-hidden="true" />
                  </Button>
                </div>}
              </div>
              {/* Only the parts the AI wrote: an empty one would show a heading with nothing under it */}
              {sections.length === 0 ? (
                <div data-slot="summary-empty" className="rounded-lg bg-muted/60 px-4 py-3 text-sm">
                  <p className="font-medium">{t.noSummary}</p>
                  <p className="text-muted-foreground">{t.noSummaryHint}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3 text-sm">
                  {sections.map(([label, body]) => (
                    <p key={label}>
                      <strong className="font-semibold">{label}</strong> {renderText(body, text.values, currency, rate)}
                    </p>
                  ))}
                </div>
              )}
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheckIcon aria-hidden="true" className="size-3.5" />
                {text.source}
              </p>
            </section>
            <SummaryLower reports={reports} version={version} text={text} onTab={onTab} />
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <section data-slot="cash-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div>
                <h2 className="text-base font-semibold">{t.cash}</h2>
                <p className="text-sm text-muted-foreground">{fill(t.cashSub, { range: period, scope: scopeText })}</p>
              </div>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-numeric text-3xl font-semibold tabular-nums">{money(cash.closing)}</span>
                <span className="text-xs text-muted-foreground">{fill(t.closing, { date: `${daysIn(month)} ${monthShort(month)}` })}</span>
              </p>
              <dl className="flex flex-col gap-2 text-sm">
                {(
                  [
                    [fill(t.opening, { date: `1 ${monthShort(month)}` }), money(cash.opening)],
                    [t.inflows, `+${money(cash.inflows)}`],
                    [t.outflows, `−${money(cash.outflows)}`],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-numeric whitespace-nowrap tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">{fill(t.cashNote, { exchange_rate: rate.toLocaleString("en-US") })}</p>
            </section>
            <section data-slot="receivables-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div>
                <h2 className="text-base font-semibold">{t.receivables}</h2>
                <p className="text-sm text-muted-foreground">{fill(t.receivablesSub, { date: `${daysIn(month)} ${monthShort(month)}` })}</p>
              </div>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="font-numeric text-3xl font-semibold tabular-nums">{money(open.receivables)}</span>
                <span className="text-xs text-muted-foreground">{t.receivablesOutstanding}</span>
              </p>
              <dl className="flex flex-col gap-2 text-sm">
                {(
                  [
                    [t.receivablesOverdue, money(open.receivables_overdue)],
                    [t.payablesOutstanding, money(open.payables)],
                    [t.payablesOverdue, money(open.payables_overdue)],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-numeric whitespace-nowrap tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">{t.overdueNote}</p>
            </section>
            <InsightsCard reports={reports} version={version} text={text} onTab={onTab} onReview={onReview} />
          </div>
      </div>
    </div>
  );
}
