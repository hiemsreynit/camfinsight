"use client";

import dynamic from "next/dynamic";
import { ChartSkeleton, Legend } from "@/components/shared/charts/chart-parts";
import { HiddenTable } from "@/components/shared/charts/hidden-table";
import { fill, messages, overviewPage } from "../content";
import type { OverviewFigures } from "../figures";
import { monthName } from "../rules";

const WeekChart = dynamic(() => import("./week-chart"), { ssr: false, loading: () => <ChartSkeleton /> });
const SourceDonut = dynamic(() => import("./source-donut"), { ssr: false, loading: () => <ChartSkeleton /> });

const COLOURS = { wholesale: "var(--chart-1)", walk_in: "var(--chart-2)", online: "var(--chart-expense)" } as const;

const monthLong = (month: string) => `${monthName(month)} ${month.slice(0, 4)}`;

export function WeekSection({ figures, scope }: { figures: OverviewFigures; scope: string }) {
  const empty = figures.total_sales === 0;
  const table = {
    columns: ["week", "wholesale_usd", "walk_in_usd", "online_usd"],
    rows: figures.sales_by_week.map((week) => [week.label, week.wholesale, week.walk_in, week.online]),
  };
  const names: Record<string, string> = { week: overviewPage.weekColumn, wholesale_usd: overviewPage.legendWholesale, walk_in_usd: overviewPage.legendWalkIn, online_usd: overviewPage.legendOnline };
  return (
    <section data-slot="week-section" aria-labelledby="sales-by-week" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="sales-by-week" className="text-base font-semibold">
            {overviewPage.byWeek}
          </h2>
          <p className="text-sm text-muted-foreground" data-slot="week-subtitle">
            {fill(overviewPage.byWeekSubtitle, { month: monthLong(figures.month), scope })}
          </p>
        </div>
        <Legend
          items={[
            { label: overviewPage.legendWholesale, colour: COLOURS.wholesale },
            { label: overviewPage.legendWalkIn, colour: COLOURS.walk_in },
            { label: overviewPage.legendOnline, colour: COLOURS.online },
          ]}
        />
      </div>
      {empty ? (
        <p className="py-16 text-center text-sm text-muted-foreground" data-slot="chart-empty">
          {fill(messages.noSalesInMonth, { month: monthLong(figures.month) })}
        </p>
      ) : (
        <>
          <HiddenTable caption={overviewPage.byWeek} table={table} x="week" columns={["wholesale_usd", "walk_in_usd", "online_usd"]} labelOf={(column) => names[column] ?? column} />
          <div data-slot="week-chart-body">
            <WeekChart
              data={figures.sales_by_week.map((week) => ({ label: week.label, wholesale: week.wholesale, walk_in: week.walk_in, online: week.online }))}
              labels={{ wholesale: overviewPage.legendWholesale, walk_in: overviewPage.legendWalkIn, online: overviewPage.legendOnline }}
            />
          </div>
        </>
      )}
    </section>
  );
}

export function SourceSection({ figures }: { figures: OverviewFigures }) {
  const empty = figures.total_sales === 0;
  const labels: Record<string, string> = { wholesale: overviewPage.sourceWholesale, walk_in: overviewPage.sourceWalkIn, online: overviewPage.sourceOnline };
  const slices = figures.sales_by_source.map((slice) => ({ key: slice.source, label: labels[slice.source], amount: slice.amount, share: slice.share, colour: COLOURS[slice.source] }));
  const table = { columns: ["source", "amount_usd", "share_percent"], rows: slices.map((slice) => [slice.label, slice.amount, slice.share]) };
  return (
    <section data-slot="source-section" aria-labelledby="sales-by-source" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div>
        <h2 id="sales-by-source" className="text-base font-semibold">
          {overviewPage.bySource}
        </h2>
        <p className="text-sm text-muted-foreground">{fill(overviewPage.bySourceSubtitle, { month: monthLong(figures.month) })}</p>
      </div>
      {empty ? (
        <p className="py-16 text-center text-sm text-muted-foreground" data-slot="chart-empty">
          {fill(messages.noSalesInMonth, { month: monthLong(figures.month) })}
        </p>
      ) : (
        <>
          <HiddenTable
            caption={overviewPage.bySource}
            table={table}
            x="source"
            columns={["amount_usd", "share_percent"]}
            labelOf={(column) => (column === "source" ? overviewPage.bySource : column === "amount_usd" ? overviewPage.total : overviewPage.shareColumn)}
          />
          <div data-slot="source-chart-body">
            <SourceDonut slices={slices} total={figures.total_sales} totalLabel={overviewPage.total} />
          </div>
        </>
      )}
    </section>
  );
}
