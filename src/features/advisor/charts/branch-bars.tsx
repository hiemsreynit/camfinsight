import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { charts, fill } from "../content";

const REVENUE = /revenue|income|sales|earn/i;
const EXPENSES = /expense|spend|spent|cost/i;

export type BranchBar = { label: string; values: Record<string, number> };

/**
 * Branches ranked as horizontal bars, one row each: easy to compare names that are long.
 * With revenue and expenses, the expenses sit over the revenue bar and the row says what
 * share of revenue they take (the higher the share, the less each dollar earned keeps).
 */
export function BranchBars({ rows, series }: { rows: BranchBar[]; series: { key: string; label: string; colour: string }[] }) {
  const revenue = series.find((s) => REVENUE.test(s.key));
  const expenses = series.find((s) => EXPENSES.test(s.key));
  const paired = revenue && expenses ? { revenue, expenses } : null;
  const main = paired ? paired.expenses : series[0];
  const scaleKey = paired ? paired.revenue.key : main.key;
  const max = Math.max(1, ...rows.map((row) => Math.max(row.values[scaleKey] ?? 0, row.values[main.key] ?? 0)));
  const ratios = paired ? rows.map((row) => ((row.values[paired.expenses.key] ?? 0) / Math.max(row.values[paired.revenue.key] ?? 0, 1e-9)) * 100) : [];
  const worst = ratios.length ? Math.max(...ratios) : null;
  return (
    <ul aria-hidden="true" data-slot="branch-bars" className="flex flex-col gap-2.5">
      {rows.map((row, index) => {
        const value = row.values[main.key] ?? 0;
        const ratio = ratios[index];
        return (
          <li key={row.label} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 sm:grid-cols-[minmax(0,10rem)_1fr_6.5rem_7.5rem]">
            <span className="truncate text-sm" title={row.label}>
              {row.label}
            </span>
            <span className="relative h-5 overflow-hidden rounded-[4px] bg-muted/50">
              {paired ? (
                <span className="absolute inset-y-0 left-0 rounded-[4px]" style={{ width: `${((row.values[paired.revenue.key] ?? 0) / max) * 100}%`, backgroundColor: paired.revenue.colour }} />
              ) : null}
              <span className="absolute inset-y-0 left-0 rounded-[4px]" style={{ width: `${(Math.max(value, 0) / max) * 100}%`, backgroundColor: main.colour }} />
            </span>
            <span className="text-right font-numeric text-sm tabular-nums">{formatMoney(value)}</span>
            {paired && ratio !== undefined ? (
              <span className={cn("hidden text-right text-xs sm:block", ratio === worst && rows.length > 1 ? "text-destructive" : "text-muted-foreground")}>
                {fill(charts.ofRevenue, { percent: `${ratio.toFixed(1)}%` })}
              </span>
            ) : (
              <span className="hidden sm:block" />
            )}
          </li>
        );
      })}
    </ul>
  );
}
