"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney, shortMoney } from "@/lib/money";

export default function CompareChart({
  rows,
  labels,
}: {
  rows: { branch_name: string; revenue: number; expenses: number }[];
  labels: { revenue: string; expenses: string };
}) {
  const config = {
    revenue: { label: labels.revenue, color: "var(--chart-1)" },
    expenses: { label: labels.expenses, color: "var(--chart-expense)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <BarChart data={rows} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="branch_name" tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          width={48}
          tickLine={false}
          axisLine={false}
          domain={[0, "auto"]}
          tickFormatter={(value: number) => shortMoney(value)}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{config[name as keyof typeof config]?.label}</span>
                  <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} isAnimationActive="auto" animationDuration={500} />
        <Bar dataKey="expenses" fill="var(--color-expenses)" radius={[4, 4, 0, 0]} isAnimationActive="auto" animationDuration={500} />
      </BarChart>
    </ChartContainer>
  );
}
