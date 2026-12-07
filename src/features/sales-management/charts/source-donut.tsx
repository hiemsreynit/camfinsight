"use client";

import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";

export type SourceSlice = { key: string; label: string; amount: number; share: number; colour: string };

export default function SourceDonut({ slices, total, totalLabel }: { slices: SourceSlice[]; total: number; totalLabel: string }) {
  const config = Object.fromEntries(slices.map((slice) => [slice.key, { label: slice.label, color: slice.colour }])) satisfies ChartConfig;
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-5">
      <div className="relative size-48 shrink-0">
        <ChartContainer config={config} className="size-48" style={{ aspectRatio: "1 / 1" }}>
          <PieChart accessibilityLayer={false}>
            <Pie data={slices} dataKey="amount" nameKey="key" innerRadius="64%" outerRadius="96%" strokeWidth={2} isAnimationActive="auto" animationDuration={500}>
              {slices.map((slice) => (
                <Cell key={slice.key} fill={slice.colour} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <span className="max-w-full truncate font-numeric text-sm font-semibold tabular-nums" data-figure="donut-total">{formatMoney(total)}</span>
          <span className="text-xs text-muted-foreground">{totalLabel}</span>
        </div>
      </div>
      <ul className="flex w-full min-w-0 flex-col gap-2">
        {slices.map((slice) => (
          <li key={slice.key} data-source={slice.key} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: slice.colour }} />
              <span className="truncate">{slice.label}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-3">
              <span className="font-numeric tabular-nums">{formatMoney(slice.amount)}</span>
              <span className="w-10 text-right font-numeric text-muted-foreground tabular-nums">{slice.share}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
