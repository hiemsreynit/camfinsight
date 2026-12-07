"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ChartColumnIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { months as t, fill } from "./content";
import { axisTicks, compactMoney, monthShort, wholeAmountText } from "./figures";
import { monthFigures } from "./report-data";
import type { Figures } from "./types";
import type { Reports } from "./use-reports";

const MonthsChart = dynamic(() => import("./charts/months-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-lg" /> });

type Measure = keyof Figures;
const MEASURES: Measure[] = ["revenue", "expenses", "net_profit"];
const COLOURS: Record<Measure, string> = { revenue: "var(--chart-1)", expenses: "var(--chart-expense)", net_profit: "var(--chart-2)" };

export function MonthsCard({ reports }: { reports: Reports }) {
  const [measure, setMeasure] = useState<Measure>("revenue");
  const { scope, rows, currency, rate, branchName } = reports;
  if (scope.key === null) return null;
  const figures = monthFigures[scope.key];
  const availableMonths = [...new Set(Object.values(rows.versions).flat().filter((version) => version.scope === scope.key && version.backend_id).map((version) => version.month))].sort().slice(-12);
  if (availableMonths.length === 0) {
    return (
      <section data-slot="months-card" aria-labelledby="months-title" className="flex flex-col gap-2 rounded-xl border bg-card p-4 sm:p-5">
        <h2 id="months-title" className="text-base font-semibold">
          {t.heading}
        </h2>
        <EmptyState icon={<ChartColumnIcon />} title={t.emptyTitle} text={t.emptyText} className="flex-1 justify-center" />
      </section>
    );
  }
  const names: Record<Measure, string> = { revenue: t.revenue, expenses: t.expenses, net_profit: t.netProfit };
  const total = availableMonths.reduce((sum, month) => sum + figures[month][measure], 0);
  const max = Math.max(...availableMonths.map((month) => figures[month][measure]));
  const ticks = axisTicks(max).map((value) => ({ value, label: compactMoney(value, currency, rate) }));
  const points = availableMonths.map((month) => ({ month: monthShort(month), value: figures[month][measure], label: wholeAmountText(figures[month][measure], currency, rate) }));
  const latest = availableMonths.length > 0 ? rows.versions[`${availableMonths[availableMonths.length - 1]}|${scope.key}`]?.[0] : undefined;
  // One month has no trend to draw: its figure stands alone until a second month has a report
  const single = availableMonths.length < 2;
  const subtitle = fill(t.subtitle, {
    start: monthShort(availableMonths[0]),
    end: monthShort(availableMonths[availableMonths.length - 1]),
    scope: scope.kind === "all" ? "all branches" : (branchName ?? ""),
    currency,
  }).replace(/^(\w+)–\1 /, "$1 ");

  return (
    <section data-slot="months-card" aria-labelledby="months-title" className="@container flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-start @xl:justify-between">
        <div className="min-w-0">
          <h2 id="months-title" className="text-base font-semibold">
            {t.heading}
          </h2>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <span className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{availableMonths.length === 1 ? "1 month with a report" : `${availableMonths.length} months with reports`}</span>
      </div>

      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-end @xl:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm text-muted-foreground">{names[measure]}</span>
          <span data-slot="months-total" className="font-numeric text-3xl font-semibold tabular-nums">
            {wholeAmountText(total, currency, rate)}
          </span>
        </div>
        <Tabs value={measure} onValueChange={(next) => setMeasure(next as Measure)}>
          <TabsList aria-label={t.measure} className="group-data-horizontal/tabs:h-12 w-full sm:w-auto">
            {MEASURES.map((value) => (
              <TabsTrigger key={value} value={value} className="h-[calc(100%-1px)] min-h-10 px-2 text-xs sm:px-3 sm:text-sm">
                {names[value]}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {single ? null : (
        <span aria-hidden="true" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="h-0.5 w-3 rounded-full" style={{ backgroundColor: COLOURS[measure] }} />
          Generated reports
        </span>
      )}
      <div className="sr-only">
        <table>
          <caption>{t.chartName}</caption>
          <thead>
            <tr>
              <th scope="col">{t.period}</th>
              {MEASURES.map((value) => (
                <th key={value} scope="col">
                  {names[value]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {availableMonths.map((month) => (
              <tr key={month} data-month={month}>
                <th scope="row">{monthShort(month)}</th>
                {MEASURES.map((value) => (
                  <td key={value}>{wholeAmountText(figures[month][value], currency, rate)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {single ? (
        <p data-slot="months-single" className="rounded-lg bg-muted/60 px-4 py-3 text-sm text-muted-foreground">
          The trend appears once a second month has a report.
        </p>
      ) : (
        <div data-slot="months-chart-body">
          <MonthsChart points={points} ticks={ticks} colour={COLOURS[measure]} name={names[measure]} />
        </div>
      )}
      {latest?.status !== "COMPLETE" ? <p className="text-sm text-muted-foreground">The latest report is Incomplete: open it to see what was missing.</p> : null}
    </section>
  );
}
