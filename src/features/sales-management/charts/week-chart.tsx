"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";

export type WeekPoint = { label: string; wholesale: number; walk_in: number; online: number };

export default function WeekChart({ data, labels }: { data: WeekPoint[]; labels: { wholesale: string; walk_in: string; online: string } }) {
  const config = {
    wholesale: { label: labels.wholesale, color: "var(--chart-1)" },
    walk_in: { label: labels.walk_in, color: "var(--chart-2)" },
    online: { label: labels.online, color: "var(--chart-expense)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <BarChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
        <YAxis width={48} tickLine={false} axisLine={false} domain={[0, "auto"]} tickFormatter={(value: number) => (value === 0 ? "$0" : value % 1000 === 0 ? `$${value / 1000}k` : `$${(value / 1000).toFixed(1)}k`)} />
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
        <Bar dataKey="wholesale" stackId="sales" fill="var(--color-wholesale)" isAnimationActive="auto" animationDuration={500} />
        <Bar dataKey="walk_in" stackId="sales" fill="var(--color-walk_in)" isAnimationActive="auto" animationDuration={500} />
        <Bar dataKey="online" stackId="sales" fill="var(--color-online)" radius={[4, 4, 0, 0]} isAnimationActive="auto" animationDuration={500} />
      </BarChart>
    </ChartContainer>
  );
}
