"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { overview } from "./content";

export default function CashPositionChart({ points, currency }: { points: { date: string; amount: number | null }[]; currency: Currency }) {
  const config = { amount: { label: overview.chartTitle, color: "var(--chart-1)" } } satisfies ChartConfig;
  const short = (value: number) => shortMoney(value, currency === "USD" ? "US$" : "៛");
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-full min-h-64 w-full" style={{ aspectRatio: "auto" }}>
      <AreaChart data={points} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id="fill-cash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-amount)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-amount)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={32} tickFormatter={(date: string) => formatDayMonth(`${date}T12:00:00+07:00`)} />
        <YAxis width={64} tickLine={false} axisLine={false} domain={[0, "auto"]} tickFormatter={short} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, payload) => formatDayMonth(`${payload?.[0]?.payload?.date}T12:00:00+07:00`)} formatter={(value) => <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value), currency)}</span>} />} />
        <Area dataKey="amount" type="monotone" stroke="var(--color-amount)" strokeWidth={2} fill="url(#fill-cash)" dot={false} isAnimationActive="auto" animationDuration={500} />
      </AreaChart>
    </ChartContainer>
  );
}
