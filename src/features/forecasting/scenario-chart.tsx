"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatDayMonth } from "@/lib/format";
import { formatMoney, shortMoney } from "@/lib/money";
import type { WhatIfDailyPoint } from "@/lib/api/forecasting";
import { builder } from "./content";

export default function ScenarioChart({ daily, name }: { daily: WhatIfDailyPoint[]; name: string }) {
  const config = {
    current: { label: builder.current, color: "var(--chart-1)" },
    scenario: { label: name, color: "var(--chart-2)" },
  } satisfies ChartConfig;
  const data = daily.map((d) => ({ label: formatDayMonth(`${d.date}T12:00:00+07:00`), current: d.baseline_cash_p50, scenario: d.scenario_cash_p50 }));
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-72 w-full" style={{ aspectRatio: "auto" }}>
      <LineChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 16, top: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={36} />
        <YAxis width={56} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={(value: number) => shortMoney(value)} />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(value, key) => (
                <div className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{key === "current" ? builder.current : name}</span>
                  <span className="font-numeric font-medium tabular-nums">{formatMoney(Number(value))}</span>
                </div>
              )}
            />
          }
        />
        <Line dataKey="current" type="monotone" stroke="var(--color-current)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive="auto" animationDuration={400} />
        <Line dataKey="scenario" type="monotone" stroke="var(--color-scenario)" strokeWidth={2} strokeDasharray="6 4" dot={false} isAnimationActive="auto" animationDuration={400} />
      </LineChart>
    </ChartContainer>
  );
}
