"use client";

import { useId } from "react";
import { Legend, SERIES_COLOURS } from "@/components/shared/charts/chart-parts";
import { columnLabel, HiddenTable, xLabel } from "@/components/shared/charts/hidden-table";
import { formatMoney } from "@/lib/money";
import type { ModelResponse } from "@/lib/types/ai-chat";
import LineChart from "@/components/shared/charts/line-chart";
import { BranchBars } from "./branch-bars";
import BarsChart from "./bars-chart";
import DonutChart from "./donut-chart";

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
/** Two periods side by side ("last_month_usd", "this_month_usd" or "september_usd", "october_usd") */
const PERIOD = new RegExp(`^(last_month|this_month|previous|current|${MONTHS})(_usd|_khr)?$`, "i");
// The earlier period recedes in grey, the later one is the brand colour
const EARLIER = "color-mix(in oklab, var(--muted-foreground) 55%, transparent)";
const LATER = "var(--chart-1)";
const REVENUE = /revenue|income|sales|earn/i;
const EXPENSES = /expense|spend|spent|cost/i;

export function AnswerChart({ response }: { response: ModelResponse }) {
  const heading = useId();
  const { chart, table } = response;
  if (!chart || !table) return null;
  const xIndex = table.columns.indexOf(chart.x);
  const title = chart.title ?? "";
  const khrCol = table.columns.find((column) => column.endsWith("_khr")) ?? "amount_khr";
  const data = table.rows.map((row) => {
    const point: Record<string, string | number> = { label: xLabel(row[xIndex]) };
    for (const column of table.columns) if (column !== chart.x) point[column] = Number(row[table.columns.indexOf(column)]);
    if (chart.type === "donut" && !(khrCol in point) && chart.y[0]) {
      point[khrCol] = Math.round(Number(point[chart.y[0]] ?? 0) * response.exchange_rate);
    }
    return point;
  });
  const periods = chart.type === "bar" && chart.y.length === 2 && chart.y.every((key) => PERIOD.test(key));
  const byBranch = chart.type === "bar" && /branch/i.test(chart.x) && table.rows.length <= 12 && !periods;
  const colourOf = (key: string, index: number) => {
    if (periods) return index === 0 ? EARLIER : LATER;
    if (byBranch && EXPENSES.test(key)) return "var(--chart-expense)";
    if (byBranch && REVENUE.test(key)) return "var(--chart-1)";
    return SERIES_COLOURS[index];
  };
  const series = chart.y.map((key, index) => ({ key, label: columnLabel(key), colour: colourOf(key, index) }));
  const hiddenColumns = chart.type === "donut" ? [...chart.y, ...table.columns.filter((column) => column.endsWith("_khr"))] : chart.y;
  return (
    <section data-slot="answer-chart" data-chart={chart.type} aria-labelledby={heading} className="flex flex-col gap-3 rounded-lg border bg-background p-3 sm:p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <h4 id={heading} className="text-sm font-semibold">
          {title}
        </h4>
        {chart.type === "donut" ? null : <Legend items={series.map((item) => ({ label: item.label, colour: item.colour }))} />}
      </div>
      <HiddenTable caption={title} table={table} x={chart.x} columns={hiddenColumns} />
      <div data-slot="chart-body">
        {chart.type === "line" ? <LineChart data={data} series={series} /> : null}
        {byBranch ? (
          <BranchBars rows={data.map((point) => ({ label: String(point.label), values: Object.fromEntries(chart.y.map((key) => [key, Number(point[key]) || 0])) }))} series={series} />
        ) : chart.type === "bar" ? (
          <BarsChart data={data} series={series} money={chart.y.every((key) => key.endsWith("_usd"))} />
        ) : null}
        {chart.type === "donut" ? <DonutChart data={data} valueKey={chart.y[0]} khrKey={khrCol} format={(value) => formatMoney(value, "USD")} /> : null}
      </div>
    </section>
  );
}
