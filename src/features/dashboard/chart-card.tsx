"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { formatMoney } from "@/lib/money";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ChartTable } from "./charts/chart-table";
import { ChangeChip } from "./change-chip";
import { PREVIOUS_MONTH, RANGE, chart, fill } from "./content";
import { wholeMoney, type DashboardFigures, type Measure } from "./figures";

const Chart = dynamic(() => import("./charts/income-spending-chart"), { ssr: false, loading: () => <ChartSkeleton /> });

function ChartSkeleton() {
  return <Skeleton className="h-52 w-full rounded-lg" />;
}

function LegendItem({ children, dashed = false, colour }: { children: React.ReactNode; dashed?: boolean; colour: string }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <span className={cn("block h-0 w-4 border-t-2", dashed ? "border-dashed" : "")} style={{ borderColor: colour }} />
      {children}
    </span>
  );
}

const dayLabel = (day: number) => fill(chart.dayLabel, { day });

const MEASURES: { value: Measure; label: string }[] = [
  { value: "income", label: chart.income },
  { value: "spending", label: chart.spending },
];

export function ChartCard({ figures, rate, action, className }: { figures: DashboardFigures; rate: number; action?: React.ReactNode; className?: string }) {
  const [measure, setMeasure] = useState<Measure>("income");
  const series = figures.chart[measure];
  const { currency } = figures;
  const points = series.october.map((october, index) => ({ day: index + 1, october, september: series.september[index] }));
  const colour = measure === "income" ? "var(--chart-1)" : "var(--chart-expense)";
  const formatDay = (day: number) => series.periodLabels?.[day - 1] ?? dayLabel(day);
  // The period's categories show when hovering the chart, not under it: a list under the chart changed the card's
  // height between the tabs and stretched Needs attention beside it (seen live). None from the service: no section.
  const breakdown = measure === "spending" ? figures.expensesByCategory : figures.incomeByCategory;
  const tooltipCategories = breakdown
    ? {
        title: fill(measure === "spending" ? chart.expensesByCategoryPeriod : chart.incomeByCategoryPeriod, { range: series.rangeLabel ?? RANGE }),
        items: breakdown.categories.map((cat) => ({ name: cat.category_name, percentage: cat.percentage, amount: formatMoney(cat.amount.shown, currency) })),
      }
    : undefined;
  const rangeText = series.rangeLabel ?? RANGE;
  // The line covers the selected range (by default the last 30 days, across two months): a month name would mislabel it
  // unless there is a previous-period line to tell apart
  const hasPrevious = series.september.some((value) => value !== null);
  const currentMonthLabel = hasPrevious ? (series.currentMonthName ?? chart.october) : chart.october;
  const previousMonthLabel = series.previousMonthName ?? PREVIOUS_MONTH;

  return (
    <section data-slot="chart-card" aria-labelledby="chart-title" className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="chart-title" className="text-base font-semibold">
            {chart.title}
          </h2>
          <p className="text-sm text-muted-foreground">{fill(series.monthly ? chart.periodMonthly : chart.period, { range: rangeText })}</p>
        </div>
        <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">{action}</div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <span data-slot="chart-measure" className="text-sm text-muted-foreground">
            {MEASURES.find((entry) => entry.value === measure)!.label}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span data-slot="chart-headline" className="font-numeric text-3xl font-semibold tabular-nums">
              {series.october_amount ? wholeMoney(series.october_amount.usd, currency, rate) : "Unavailable"}
            </span>
            {/* The income-spending API returns one period only: with nothing to compare, say nothing rather than "unavailable" */}
            {series.change === null ? null : <ChangeChip value={series.change} rise={series.rise} />}
          </div>
          {series.september_amount ? (
            <span data-slot="chart-previous" className="font-numeric text-sm tabular-nums text-muted-foreground">
              {fill(chart.previous, { amount: wholeMoney(series.september_amount.usd, currency, rate), previous_month: previousMonthLabel })}
            </span>
          ) : null}
        </div>
        <Tabs value={measure} onValueChange={(next) => setMeasure(next as Measure)}>
          <TabsList aria-label={chart.measure} className="group-data-horizontal/tabs:h-12 w-full sm:w-auto">
            {MEASURES.map((entry) => (
              <TabsTrigger key={entry.value} value={entry.value} className="h-[calc(100%-1px)] min-h-10 px-3 text-sm">
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
      <div className="flex flex-wrap gap-4">
        <LegendItem colour={colour}>{currentMonthLabel}</LegendItem>
        {hasPrevious ? (
          <LegendItem colour="var(--chart-4)" dashed>
            {previousMonthLabel}
          </LegendItem>
        ) : null}
      </div>
      <ChartTable
        caption={chart.title}
        columns={{ date: chart.tableDate, october: currentMonthLabel, september: previousMonthLabel }}
        points={points}
        currency={currency}
        rate={rate}
        dayLabel={formatDay}
        none={chart.tableSeptemberNone}
      />
      {points.length > 0 ? <Chart points={points} ticks={series.ticks} measure={measure} currency={currency} rate={rate} labels={{ october: currentMonthLabel, september: previousMonthLabel, day: formatDay }} categories={tooltipCategories} /> : <p role="status" className="rounded-lg border p-6 text-sm text-muted-foreground">Chart data is unavailable for the selected period.</p>}
    </section>
  );
}
