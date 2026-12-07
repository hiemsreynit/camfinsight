"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { details } from "./content";

export default function BalanceChart({ points, currency }: { points: { date: string; balance: number }[]; currency: Currency }) {
  const config = { balance: { label: details.balanceChart, color: "var(--chart-1)" } } satisfies ChartConfig;
  const short = (value: number) => shortMoney(value, currency === "USD" ? "$" : "៛");
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-64 w-full" style={{ aspectRatio: "auto" }}>
      <AreaChart data={points} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id="fill-balance" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-balance)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-balance)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={32} tickFormatter={(date: string) => formatDayMonth(`${date}T12:00:00+07:00`)} />
        <YAxis width={64} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={short} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, payload) => formatDayMonth(`${payload?.[0]?.payload?.date}T12:00:00+07:00`)} formatter={(value) => <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value), currency)}</span>} />} />
        <Area dataKey="balance" type="monotone" stroke="var(--color-balance)" strokeWidth={2} fill="url(#fill-balance)" dot={false} isAnimationActive="auto" animationDuration={500} />
      </AreaChart>
    </ChartContainer>
  );
}
