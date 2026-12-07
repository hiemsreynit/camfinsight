"use client";

import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { compactMoney, convert, type Measure } from "../figures";

const colours: Record<Measure, string> = { income: "var(--chart-1)", spending: "var(--chart-expense)" };

/** The days with a label: every other day, 1 to 31, as the frames draw */
const DAY_TICKS = Array.from({ length: 16 }, (_, index) => index * 2 + 1);

export type ChartPoint = { day: number; october: number; september: number | null };

/** The period's categories, shown under the hovered day (they are totals for the whole period, not that day) */
export type TooltipCategories = { title: string; items: { name: string; percentage: number; amount: string }[] };
const TOOLTIP_CATEGORIES = 5;

export default function IncomeSpendingChart({
  points,
  ticks,
  measure,
  currency,
  rate,
  labels,
  categories,
}: {
  points: ChartPoint[];
  /** The y axis in dollars: 0 and four steps */
  ticks: number[];
  measure: Measure;
  currency: Currency;
  rate: number;
  labels: { october: string; september: string; day: (day: number) => string };
  categories?: TooltipCategories;
}) {
  const config = {
    october: { label: labels.october, color: colours[measure] },
    september: { label: labels.september, color: "var(--chart-4)" },
  } satisfies ChartConfig;
  const shown = (usd: number) => formatMoney(convert(usd, currency, rate), currency);
  return (
    <ChartContainer config={config} aria-hidden="true" className="h-52 w-full" style={{ aspectRatio: "auto" }}>
      <ComposedChart data={points} accessibilityLayer={false} margin={{ left: 0, right: 8 }}>
        <defs>
          <linearGradient id={`fill-${measure}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="var(--color-october)" stopOpacity={0.25} />
            <stop offset="95%" stopColor="var(--color-october)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="day"
          ticks={DAY_TICKS}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          interval="preserveStartEnd"
          minTickGap={24}
          tickFormatter={(day: number) => labels.day(day)}
        />
        <YAxis
          width={currency === "KHR" ? 56 : 48}
          tickLine={false}
          axisLine={false}
          domain={[0, ticks[ticks.length - 1]]}
          ticks={ticks}
          tickFormatter={(usd: number) => compactMoney(convert(usd, currency, rate), currency)}
        />
        <ChartTooltip
          cursor={false}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const day = Number(payload[0]?.payload?.day);
            return (
              <div data-slot="chart-tooltip" className="grid min-w-44 max-w-64 items-start gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                <p className="font-medium">{labels.day(day)}</p>
                {payload
                  .filter((entry) => entry.value !== null && entry.value !== undefined)
                  .map((entry) => (
                    <div key={String(entry.dataKey)} className="flex w-full items-center justify-between gap-4">
                      <span className="text-muted-foreground">{entry.dataKey === "september" ? labels.september : labels.october}</span>
                      <span className="font-numeric font-medium tabular-nums">{shown(Number(entry.value))}</span>
                    </div>
                  ))}
                {categories && categories.items.length > 0 ? (
                  <div className="mt-1 grid gap-1 border-t border-border/50 pt-1.5">
                    <p className="text-muted-foreground">{categories.title}</p>
                    {categories.items.slice(0, TOOLTIP_CATEGORIES).map((cat) => (
                      <div key={cat.name} className="flex w-full items-center justify-between gap-3">
                        <span className="min-w-0 truncate">{cat.name}</span>
                        <span className="shrink-0 font-numeric tabular-nums text-muted-foreground">
                          {cat.percentage.toFixed(1)}% · {cat.amount}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          }}
        />
        <Area dataKey="october" type="monotone" stroke="var(--color-october)" strokeWidth={2} fill={`url(#fill-${measure})`} dot={false} isAnimationActive="auto" animationDuration={500} />
        <Line dataKey="september" type="monotone" stroke="var(--color-september)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} connectNulls={false} isAnimationActive="auto" animationDuration={500} />
      </ComposedChart>
    </ChartContainer>
  );
}
