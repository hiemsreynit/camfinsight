"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";
import type { DailyPoint } from "../branch-figures-data";

export type DailySeries = "revenue" | "expenses" | "net_profit";

const colours: Record<DailySeries, string> = {
  revenue: "var(--chart-1)",
  expenses: "var(--chart-expense)",
  net_profit: "var(--chart-2)",
};

export default function DailyChart({
  points,
  series,
  label,
  dayLabel,
}: {
  points: DailyPoint[] | null;
  series: DailySeries;
  label: string;
  dayLabel: (date: string) => string;
}) {
  const config = { value: { label, color: colours[series] } } satisfies ChartConfig;
  const data = (points ?? []).map((point) => ({ date: point.date, value: point[series] }));
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <AreaChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id={`fill-${series}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-value)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-value)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval="preserveStartEnd"
          minTickGap={24}
          tickFormatter={(date: string) => dayLabel(date)}
        />
        <YAxis
          width={48}
          tickLine={false}
          axisLine={false}
          domain={[0, "auto"]}
          tickFormatter={(value: number) => `$${value}`}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => dayLabel(String(payload?.[0]?.payload?.date ?? ""))}
              formatter={(value) => <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value))}</span>}
            />
          }
        />
        <Area dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} fill={`url(#fill-${series})`} dot={false} isAnimationActive="auto" animationDuration={500} />
      </AreaChart>
    </ChartContainer>
  );
}
