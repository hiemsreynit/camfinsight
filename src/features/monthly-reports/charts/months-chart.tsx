"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

export type MonthPoint = { month: string; value: number; label: string };

export default function MonthsChart({ points, ticks, colour, name }: { points: MonthPoint[]; ticks: { value: number; label: string }[]; colour: string; name: string }) {
  const config = { value: { label: name, color: colour } } satisfies ChartConfig;
  const labels = new Map(ticks.map((tick) => [tick.value, tick.label]));
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <AreaChart data={points} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id="fill-months" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-value)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
        <YAxis
          width={64}
          tickLine={false}
          axisLine={false}
          domain={[0, ticks[ticks.length - 1]?.value ?? 0]}
          ticks={ticks.map((tick) => tick.value)}
          tickFormatter={(value: number) => labels.get(value) ?? String(value)}
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={(_, __, item) => <span className="font-numeric font-medium tabular-nums">{String((item?.payload as MonthPoint | undefined)?.label ?? "")}</span>} />} />
        <Area dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} fill="url(#fill-months)" dot={false} isAnimationActive="auto" animationDuration={500} />
      </AreaChart>
    </ChartContainer>
  );
}
