"use client";

import Link from "next/link";
import { ArrowRightIcon, Building2Icon, DownloadIcon, FlagIcon, ReceiptTextIcon, SlidersHorizontalIcon, TargetIcon, TrendingDownIcon, TrendingUpIcon, WalletIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { BudgetMonthsView, BudgetSummary } from "./actions";
import type { BudgetMonth } from "./budget-model";
import { budgetTab, budgets, fill, plans, whatIfTab } from "./content";
import { addDays } from "./forecast-math";
import { dayText } from "./overview-tab";
import { FILL, InfoList, InfoRow, Panel } from "./parts";

const plain = (amount: number) => formatMoney(amount, "USD", { symbol: false });
const scope = (b: BudgetSummary) => b.branch_name ?? budgets.allBranches;

const STATE_TONE: Record<"not-started" | "ahead" | "close" | "behind", StatusTone> = { "not-started": "neutral", ahead: "success", close: "info", behind: "warning" };

/** The design's What-if tab once a target budget is saved: the current budget's targets, month by month against what is recorded, the previous budget's result, and every saved budget */
export function BudgetOverview({ today, list, current, previous }: { today: string; list: BudgetSummary[]; current: BudgetMonthsView | null; previous: BudgetMonthsView | null }) {
  const shown = current ?? previous;
  return (
    <div className="flex flex-col gap-4">
      {shown ? <TargetCards view={shown} /> : null}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* The last table grows to the height of the right-hand column, so both sides end together */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          {current ? <MonthsPanel view={current} today={today} className={previous ? undefined : "flex-1"} /> : null}
          {previous ? <MonthsPanel view={previous} today={today} previous className="flex-1" /> : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <SavedBudgets list={list} />
          <PlanPanel />
        </div>
      </div>
    </div>
  );
}

function TargetCards({ view }: { view: BudgetMonthsView }) {
  const b = view.budget;
  const label = b.phase === "active" ? budgetTab.activeBudget : b.phase === "upcoming" ? budgetTab.nextBudget : budgetTab.latestBudget;
  const line = b.phase === "active" ? budgetTab.scopeFrom : b.phase === "upcoming" ? budgetTab.scopeStarts : budgetTab.scopeEnded;
  const net = b.revenue - b.expenses;
  return (
    <div data-slot="budget-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label={label} value={<span className="block truncate font-sans text-2xl">{b.name}</span>} icon={<TargetIcon />}>
        <p>{fill(line, { branch: scope(b), date: dayText(b.phase === "ended" ? b.period_end : b.period_start) })}</p>
      </KpiCard>
      <KpiCard label={budgetTab.revenueTarget} value={<Money amount={b.revenue} />} unit="USD" keepFigure icon={<TrendingUpIcon />}>
        <p>{fill(budgetTab.period, { from: dayText(b.period_start), to: dayText(b.period_end) })}</p>
      </KpiCard>
      <KpiCard label={budgetTab.expenseLimit} value={<Money amount={b.expenses} />} unit="USD" keepFigure icon={<ReceiptTextIcon />}>
        <p>{fill(budgetTab.period, { from: dayText(b.period_start), to: dayText(b.period_end) })}</p>
      </KpiCard>
      <KpiCard label={budgetTab.netTarget} value={<Money amount={net} className={net < 0 ? "text-destructive" : undefined} />} unit="USD" keepFigure icon={<WalletIcon />}>
        <p>{budgetTab.netText}</p>
      </KpiCard>
    </div>
  );
}

/** Green when the actual beats its target to date, red when it misses; a dash before the month starts */
function Actual({ value, target, more }: { value: number | null; target: number; /** "more is better" (revenue) or not (expenses) */ more: boolean }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  const good = more ? value >= target : value <= target;
  return <span className={good ? "text-success" : "text-destructive"}>{plain(value)}</span>;
}

function monthNote(m: BudgetMonth, today: string): string | null {
  if (m.state === "not-started" && m.from === today) return budgetTab.startedToday;
  if (m.state === "not-started") return m.from === addDays(today, 1) ? budgetTab.startsTomorrow : fill(budgetTab.startsOn, { date: dayText(m.from) });
  if (m.state === "in-progress") return fill(budgetTab.recordedDays, { n: m.recorded_days, m: m.days });
  return null;
}

function MonthsPanel({ view, today, previous = false, className }: { view: BudgetMonthsView; today: string; previous?: boolean; className?: string }) {
  const b = view.budget;
  return (
    <Panel
      title={previous ? fill(budgetTab.previousTitle, { from: dayText(b.period_start), to: dayText(b.period_end) }) : budgetTab.targetsTitle}
      text={previous ? fill(budgetTab.previousText, { name: b.name }) : `${b.name} · ${budgetTab.targetsText}`}
      action={
        previous ? null : (
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
            <Link href={`/forecasting/budgets/${b.id}?print=1`} className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 px-4")}>
              <DownloadIcon aria-hidden="true" />
              {budgets.exportPdf}
            </Link>
            <Link href={`/forecasting/budgets/${b.id}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 px-4")}>
              {budgetTab.open}
              <ArrowRightIcon aria-hidden="true" />
            </Link>
          </div>
        )
      }
      bodyClassName="-mx-5 -mb-5"
      className={className}
    >
      {view.months.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">{budgetTab.noMonths}</p>
      ) : (
        <Table data-slot={previous ? "previous-budget" : "targets-vs-actual"} className="min-w-[40rem] [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{budgetTab.month}</TableHead>
              <TableHead scope="col" className="text-right">
                {budgetTab.revenueTarget}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {budgetTab.revenueActual}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {budgetTab.expenseLimit}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {budgetTab.expensesActual}
              </TableHead>
              <TableHead scope="col">{previous ? budgetTab.result : budgetTab.status}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.months.map((m) => {
              const note = monthNote(m, today);
              const key = m.result ?? "not-started";
              return (
                <TableRow key={m.month} data-row={m.month}>
                  <TableCell className="min-w-36 whitespace-normal">
                    <span className="block whitespace-nowrap">{formatMonth(m.month)}</span>
                    {note ? <span className="block text-xs text-muted-foreground">{note}</span> : null}
                  </TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">{plain(m.revenue_target)}</TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">
                    <Actual value={m.revenue_actual} target={m.revenue_target_to_date} more />
                  </TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">{plain(m.expense_limit)}</TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">
                    <Actual value={m.expenses_actual} target={m.expense_limit_to_date} more={false} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={STATE_TONE[key]}>{previous && m.result ? budgetTab.results[m.result] : budgetTab.states[key]}</StatusBadge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Panel>
  );
}

const PHASE_TONE: Record<BudgetSummary["phase"], StatusTone> = { active: "success", upcoming: "info", ended: "neutral" };

function SavedBudgets({ list, className }: { list: BudgetSummary[]; className?: string }) {
  return (
    <Panel
      className={className}
      bodyClassName="flex flex-1 flex-col"
      title={budgetTab.savedTitle}
      action={
        <Link href="/forecasting/scenarios/new" className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          {budgetTab.newScenario}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      }
    >
      <ul data-slot="saved-budgets" className="flex flex-col">
        {list.map((b) => (
          <li key={b.id} className="border-b py-3 first:pt-0 last:border-b-0">
            <Link href={`/forecasting/budgets/${b.id}`} aria-label={fill(budgets.open, { name: b.name })} className="flex items-center gap-3 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&:hover_.name]:text-primary">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-4">
                <FlagIcon />
              </span>
              <span className="min-w-0 flex-1">
                <span className="name block truncate text-sm font-medium">{b.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{fill(budgetTab.savedLine, { from: dayText(b.period_start), to: dayText(b.period_end), branch: scope(b) })}</span>
              </span>
              <StatusBadge tone={PHASE_TONE[b.phase]} className="shrink-0">
                {budgetTab.phases[b.phase]}
              </StatusBadge>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-4 text-xs text-muted-foreground">{budgetTab.savedNote}</p>
    </Panel>
  );
}

const PLAN_ICONS = { "new-branch": <Building2Icon />, supplier: <ReceiptTextIcon />, "sales-drop": <TrendingDownIcon /> } as const;

const PLANS = [
  ...plans.map((p) => ({ key: p.preset, icon: PLAN_ICONS[p.preset], title: p.title, text: p.text, href: `/forecasting/scenarios/new?preset=${p.preset}` })),
  { key: "blank", icon: <SlidersHorizontalIcon />, title: whatIfTab.blank, text: whatIfTab.blankText, href: "/forecasting/scenarios/new" },
];

function PlanPanel() {
  return (
    <Panel title={budgetTab.planTitle} text={budgetTab.planText} bodyClassName={FILL}>
      <InfoList>
        {PLANS.map((p) => (
          <InfoRow key={p.key} icon={p.icon} title={p.title} text={p.text} href={p.href} linkLabel={budgetTab.tryIt} />
        ))}
      </InfoList>
    </Panel>
  );
}
