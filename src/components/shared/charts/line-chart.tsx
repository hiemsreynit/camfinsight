"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatMoney, shortMoney } from "@/lib/money";

export default function RevenueLine({
  data,
  series,
  dots = true,
  yTick = (value: number) => shortMoney(value),
  connectNulls = false,
  minTickGap = 5,
}: {
  data: Record<string, string | number | null>[];
  series: { key: string; label: string; colour: string }[];
  dots?: boolean;
  yTick?: (value: number) => string;
  connectNulls?: boolean;
  /** The least space between two x labels; Recharts' own default */
  minTickGap?: number;
}) {
  const config = Object.fromEntries(series.map((item) => [item.key, { label: item.label, color: item.colour }])) satisfies ChartConfig;
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-64 w-full" style={{ aspectRatio: "auto" }}>
      <LineChart data={data} accessibilityLayer={false} margin={{ left: 0, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={minTickGap} />
        <YAxis width={48} tickLine={false} axisLine={false} domain={["auto", "auto"]} tickFormatter={yTick} />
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
        {series.map((item) => (
          <Line key={item.key} dataKey={item.key} type="monotone" stroke={`var(--color-${item.key})`} strokeWidth={2} dot={dots ? { r: 3 } : false} connectNulls={connectNulls} isAnimationActive="auto" animationDuration={500} />
        ))}
      </LineChart>
    </ChartContainer>
  );
}
