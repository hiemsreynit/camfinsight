"use client";

import { Cell, Pie, PieChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { categoriesTab } from "./content";

const COLOURS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-expense)", "var(--chart-4)", "var(--chart-5)"];

export default function CategoryDonut({ rows, total, currency }: { rows: { category_name: string; total: number }[]; total: number; currency: Currency }) {
  const config = { total: { label: categoriesTab.total } } satisfies ChartConfig;
  return (
    <div className="relative mx-auto h-56 w-56" aria-hidden="true">
      <ChartContainer config={config} className="h-56 w-56" style={{ aspectRatio: "auto" }}>
        <PieChart accessibilityLayer={false}>
          <Pie data={rows} dataKey="total" nameKey="category_name" innerRadius={70} outerRadius={104} paddingAngle={2} stroke="none" isAnimationActive="auto">
            {rows.map((row, index) => (
              <Cell key={row.category_name} fill={COLOURS[index % COLOURS.length]} />
            ))}
          </Pie>
        </PieChart>
      </ChartContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs text-muted-foreground">{categoriesTab.total}</span>
        <span className="font-numeric text-sm font-semibold tabular-nums">{formatMoney(total, currency)}</span>
      </div>
    </div>
  );
}
