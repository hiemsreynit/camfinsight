"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/money";
import type { CumulativePoint } from "./budget-model";
import { budgets } from "./content";

/** Running totals over the budget's period: the budget, the AI forecast it was made from, and what is recorded */
export default function BudgetChart({ points, measure }: { points: CumulativePoint[]; measure: "revenue" | "expenses" }) {
  const config = {
    budget: { label: budgets.lineBudget, color: "var(--chart-2)" },
    forecast: { label: budgets.lineForecast, color: "var(--chart-1)" },
    actual: { label: budgets.lineActual, color: "var(--foreground)" },
  } satisfies ChartConfig;
  const data = points.map((p) => ({
    label: formatDayMonth(`${p.date}T12:00:00+07:00`),
    budget: measure === "revenue" ? p.budget_revenue : p.budget_expenses,
    forecast: measure === "revenue" ? p.forecast_revenue : p.forecast_expenses,
    actual: measure === "revenue" ? p.actual_revenue : p.actual_expenses,
  }));
  const names: Record<string, string> = { budget: budgets.lineBudget, forecast: budgets.lineForecast, actual: budgets.lineActual };
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full print:h-64" style={{ aspectRatio: "auto" }}>
      <LineChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 16, top: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={36} />
        <YAxis width={56} tickLine={false} axisLine={false} domain={[0, "auto"]} tickFormatter={(value: number) => shortMoney(value)} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value, key) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{names[String(key)]}</span>
                  <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Line dataKey="forecast" type="monotone" stroke="var(--color-forecast)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
        <Line dataKey="budget" type="monotone" stroke="var(--color-budget)" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line dataKey="actual" type="monotone" stroke="var(--color-actual)" strokeWidth={2.5} dot={false} connectNulls={false} isAnimationActive={false} />
      </LineChart>
    </ChartContainer>
  );
}
