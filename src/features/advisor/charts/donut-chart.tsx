"use client";

import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";
import { charts } from "../content";

const COLOURS = ["var(--chart-1)", "var(--chart-expense)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const;

/** Whole dollars in the middle of the ring: "$31,940" reads at a glance, the cents are in the legend */
const wholeDollars = (value: number) => `$${Math.round(value).toLocaleString("en-US")}`;

export default function ExpensesDonut({
  data,
  valueKey,
  khrKey,
  format,
}: {
  data: Record<string, string | number>[];
  valueKey: string;
  khrKey: string;
  format: (value: number) => string;
}) {
  const config = Object.fromEntries(data.map((row, index) => [String(row.label), { label: String(row.label), color: COLOURS[index % COLOURS.length] }])) satisfies ChartConfig;
  const total = data.reduce((sum, row) => sum + Math.max(Number(row[valueKey]) || 0, 0), 0);
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative size-48 shrink-0">
        <ChartContainer config={config} className="size-48" style={{ aspectRatio: "1 / 1" }}>
          <PieChart accessibilityLayer={false}>
            <Pie data={data} dataKey={valueKey} nameKey="label" innerRadius="64%" outerRadius="95%" strokeWidth={2} isAnimationActive="auto" animationDuration={500}>
              {data.map((row, index) => (
                <Cell key={String(row.label)} fill={COLOURS[index % COLOURS.length]} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <span data-slot="donut-total" className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-numeric text-lg font-semibold tabular-nums">{wholeDollars(total)}</span>
          <span className="text-xs text-muted-foreground">{charts.donutTotal}</span>
        </span>
      </div>
      <ul className="flex w-full min-w-0 flex-col gap-2">
        {data.map((row, index) => {
          const value = Number(row[valueKey]) || 0;
          return (
            <li key={String(row.label)} className="grid grid-cols-[minmax(0,1fr)_auto_3.5rem] items-center gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: COLOURS[index % COLOURS.length] }} />
                <span className="truncate">{row.label}</span>
              </span>
              <span className="flex flex-col items-end">
                <span className="font-numeric font-medium tabular-nums">{format(value)}</span>
                <span className="font-numeric text-xs text-muted-foreground tabular-nums">{formatMoney(Number(row[khrKey]), "KHR")}</span>
              </span>
              <span data-slot="donut-share" className="text-right font-numeric text-xs text-muted-foreground tabular-nums">
                {total > 0 ? `${((Math.max(value, 0) / total) * 100).toFixed(1)}%` : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
