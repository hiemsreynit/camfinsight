"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

export type DayPoint = { day: number; revenue: number; expenses: number };

export default function DailyChart({
  points,
  ticks,
  names,
  dayLabel,
}: {
  points: DayPoint[];
  ticks: { value: number; label: string }[];
  names: { revenue: string; expenses: string };
  dayLabel: (day: number) => string;
}) {
  const config = { revenue: { label: names.revenue, color: "var(--chart-1)" }, expenses: { label: names.expenses, color: "var(--chart-expense)" } } satisfies ChartConfig;
  const labels = new Map(ticks.map((tick) => [tick.value, tick.label]));
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <AreaChart data={points} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id="fill-daily-revenue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-revenue)" stopOpacity={0.2} />
            <stop offset="95%" stopColor="var(--color-revenue)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={24} tickFormatter={(day: number) => dayLabel(day)} />
        <YAxis width={56} tickLine={false} axisLine={false} domain={[0, ticks[ticks.length - 1]?.value ?? 0]} ticks={ticks.map((tick) => tick.value)} tickFormatter={(value: number) => labels.get(value) ?? String(value)} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, payload) => dayLabel(Number(payload?.[0]?.payload?.day))} />} />
        <Area dataKey="revenue" type="monotone" stroke="var(--color-revenue)" strokeWidth={2} fill="url(#fill-daily-revenue)" dot={false} isAnimationActive="auto" animationDuration={500} />
        <Area dataKey="expenses" type="monotone" stroke="var(--color-expenses)" strokeWidth={2} fill="none" dot={false} isAnimationActive="auto" animationDuration={500} />
      </AreaChart>
    </ChartContainer>
  );
}
