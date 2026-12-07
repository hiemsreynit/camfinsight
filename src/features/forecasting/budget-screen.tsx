"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRightIcon, FlagIcon, PrinterIcon, Trash2Icon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { WhatIfScenarios } from "@/lib/api/forecasting";
import { formatMoney } from "@/lib/money";
import { canAccess } from "@/lib/permissions";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { deleteTargetBudgetAction, loadBudgetAction, type BudgetView } from "./actions";
import { compareWithActuals, type VsBudget } from "./budget-model";
import { budgets, fill, loadError } from "./content";
import { addDays } from "./forecast-math";
import { ManagerNotice } from "./other-states";
import { dayText } from "./overview-tab";

const BudgetChart = dynamic(() => import("./budget-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-lg" /> });

type Load = { status: "loading" } | { status: "ready"; view: BudgetView } | { status: "missing" } | { status: "error"; message: string };

/** A target budget (spec 2.11) against what is recorded: to date, running totals, week by week; printable as PDF */
export function BudgetScreen({ budget_id }: { budget_id: string }) {
  const user = useCurrentUser();
  if (user !== null && !canAccess(user, "forecasting")) return <ManagerNotice branch={null} />;
  return <Budget budget_id={budget_id} />;
}

function Budget({ budget_id }: { budget_id: string }) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void loadBudgetAction(budget_id).then((res) => {
      if (!active) return;
      setLoad(res.ok ? { status: "ready", view: res.view } : res.notFound ? { status: "missing" } : { status: "error", message: res.message });
    });
    return () => {
      active = false;
    };
  }, [budget_id, attempt]);
  // Opened from the What-if tab's "Export PDF": print once the page (and its chart) has drawn
  useEffect(() => {
    if (load.status !== "ready" || !new URLSearchParams(window.location.search).has("print")) return;
    const timer = window.setTimeout(() => window.print(), 800);
    return () => window.clearTimeout(timer);
  }, [load.status]);

  if (load.status === "loading") {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-16 w-2/3 rounded-lg" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }
  if (load.status === "missing") return <NotFoundScreen title={budgets.notFound} href="/forecasting?tab=what-if" linkLabel={budgets.back} />;
  if (load.status === "error") {
    return (
      <section className="rounded-xl border bg-card">
        <EmptyState title={load.message || budgets.loadFailed}>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => {
              setLoad({ status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            {loadError.tryAgain}
          </Button>
        </EmptyState>
      </section>
    );
  }
  return <BudgetReport view={load.view} />;
}

function BudgetReport({ view }: { view: BudgetView }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const [measure, setMeasure] = useState<"revenue" | "expenses">("revenue");
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const c = compareWithActuals(view.plan, view.actual, view.today);
  const branch = view.branch_name ?? budgets.allBranches;

  async function remove() {
    setPending(true);
    const res = await deleteTargetBudgetAction(view.id);
    setPending(false);
    if (!res.ok) {
      notify({ title: res.message || budgets.deleteFailed, tone: "error" });
      return;
    }
    setDeleting(false);
    notify({ title: budgets.deleted });
    router.push("/forecasting?tab=what-if");
  }

  return (
    <div ref={root} data-slot="budget-report" className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-muted-foreground print:hidden">
        <Link href="/forecasting?tab=what-if" className="rounded hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          {budgets.back}
        </Link>
        <ChevronRightIcon aria-hidden="true" className="size-4" />
        <span aria-current="page" className="font-medium text-foreground">
          {budgets.breadcrumb}
        </span>
      </nav>

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {view.name}
            </h1>
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-accent-foreground">
              <FlagIcon aria-hidden="true" className="size-3" />
              {budgets.badge}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {fill(budgets.subtitle, { branch, from: dayText(view.period_start), to: dayText(view.period_end), saved: dayText(view.created_at.slice(0, 10)) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={() => window.print()}>
            <PrinterIcon aria-hidden="true" className="size-4" />
            {budgets.exportPdf}
          </Button>
          <Button type="button" variant="outline" className="h-10 gap-2 px-4 text-destructive" onClick={() => setDeleting(true)}>
            <Trash2Icon aria-hidden="true" className="size-4" />
            {budgets.delete}
          </Button>
        </div>
      </div>

      {c.elapsed === 0 ? (
        <p role="status" className="rounded-lg border bg-muted/40 p-4 text-sm text-muted-foreground">
          {fill(budgets.notStarted, { date: dayText(view.period_start) })}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3 print:grid-cols-3">
        <ToDateCard title={budgets.revenueToDate} figures={c.revenue} riseIsGood />
        <ToDateCard title={budgets.expensesToDate} figures={c.expenses} riseIsGood={false} />
        <section className="flex flex-col gap-2 rounded-xl border bg-card p-5">
          <h2 className="text-sm text-muted-foreground">{budgets.progress}</h2>
          <p className="font-numeric text-2xl font-semibold tabular-nums">{fill(budgets.progressValue, { elapsed: c.elapsed, total: c.total })}</p>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-primary" style={{ width: `${(c.elapsed / Math.max(c.total, 1)) * 100}%` }} />
          </span>
          {c.through ? <p className="text-xs text-muted-foreground">{fill(budgets.through, { date: dayText(c.through) })}</p> : null}
        </section>
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        {fill(budgets.fullPeriod, { revenue: formatMoney(c.full.revenue), expenses: formatMoney(c.full.expenses), cash: formatMoney(c.full.closing_cash) })}
      </p>

      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 print:break-inside-avoid">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">{budgets.chartTitle}</h2>
            <p className="text-sm text-muted-foreground">{fill(budgets.chartText, { from: dayText(view.period_start) })}</p>
          </div>
          <Tabs value={measure} onValueChange={(next) => setMeasure(next as "revenue" | "expenses")} className="print:hidden">
            <TabsList className="group-data-horizontal/tabs:h-10">
              <TabsTrigger value="revenue" className="h-[calc(100%-1px)] px-3">
                {budgets.tabRevenue}
              </TabsTrigger>
              <TabsTrigger value="expenses" className="h-[calc(100%-1px)] px-3">
                {budgets.tabExpenses}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-muted-foreground" aria-hidden="true">
          <Legend colour="var(--chart-2)" label={budgets.lineBudget} />
          <Legend colour="var(--chart-1)" label={budgets.lineForecast} dashed />
          <Legend colour="var(--foreground)" label={budgets.lineActual} />
        </div>
        <BudgetChart points={c.points} measure={measure} />
      </section>

      <section className="overflow-hidden rounded-xl border bg-card print:break-inside-avoid">
        <h2 className="p-5 text-base font-semibold">{budgets.weeksTitle}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th scope="col" rowSpan={2} className="px-5 py-2 text-left font-medium">
                  {budgets.colWeek}
                </th>
                <th scope="colgroup" colSpan={3} className="px-3 pt-2 text-center font-medium">
                  {budgets.revenueGroup}
                </th>
                <th scope="colgroup" colSpan={3} className="px-3 pt-2 text-center font-medium">
                  {budgets.expensesGroup}
                </th>
              </tr>
              <tr>
                {[budgets.colBudget, budgets.colActual, budgets.colGap, budgets.colBudget, budgets.colActual, budgets.colGap].map((h, i) => (
                  <th key={i} scope="col" className="px-3 pb-2 text-right font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.weeks.map((w) => (
                <tr key={w.from} className="border-b last:border-b-0">
                  <th scope="row" className="px-5 py-2.5 text-left font-medium whitespace-nowrap">
                    {w.from === w.to ? dayText(w.from) : `${dayText(w.from)} – ${dayText(w.to)}`}
                    {w.so_far ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">{budgets.soFar}</span> : null}
                  </th>
                  <Money value={w.budget_revenue} />
                  <Money value={w.actual_revenue} />
                  <Gap actual={w.actual_revenue} budget={w.budget_revenue} riseIsGood />
                  <Money value={w.budget_expenses} />
                  <Money value={w.actual_expenses} />
                  <Gap actual={w.actual_expenses} budget={w.budget_expenses} riseIsGood={false} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Assumptions scenarios={view.plan.scenarios} start={view.period_start} />

      <p className="hidden text-xs text-muted-foreground print:block">{fill(budgets.printedOn, { date: dayText(view.today) })}</p>

      <AppDialog
        open={deleting}
        onOpenChange={(next) => !pending && setDeleting(next)}
        pending={pending}
        closeLabel={budgets.cancel}
        icon={<Trash2Icon />}
        iconTone="destructive"
        title={fill(budgets.deleteTitle, { name: view.name })}
        description={budgets.deleteText}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => setDeleting(false)}>
              {budgets.cancel}
            </Button>
            <PendingButton type="button" compact variant="destructive" pending={pending} onClick={() => void remove()}>
              {budgets.deleteConfirm}
            </PendingButton>
          </>
        }
      />
    </div>
  );
}

const pctText = (pct: number | null) => (pct === null ? "" : `${Math.abs(pct).toFixed(1)}%`);

function ToDateCard({ title, figures, riseIsGood }: { title: string; figures: VsBudget; riseIsGood: boolean }) {
  const good = figures.gap === 0 ? null : figures.gap > 0 === riseIsGood;
  return (
    <section className="flex flex-col gap-1 rounded-xl border bg-card p-5">
      <h2 className="text-sm text-muted-foreground">{title}</h2>
      <p className="font-numeric text-2xl font-semibold tabular-nums">{formatMoney(figures.actual)}</p>
      <p className="font-numeric text-xs text-muted-foreground tabular-nums">{fill(budgets.budgetToDate, { amount: formatMoney(figures.budget) })}</p>
      <p className={cn("mt-1 font-numeric text-sm font-medium tabular-nums", good === null ? "text-muted-foreground" : good ? "text-success" : "text-destructive")}>
        {figures.gap === 0
          ? budgets.onBudget
          : fill(figures.gap > 0 ? budgets.ahead : budgets.behind, { amount: formatMoney(Math.abs(figures.gap)), pct: pctText(figures.pct) })}
      </p>
    </section>
  );
}

function Money({ value }: { value: number | null }) {
  return <td className="px-3 py-2.5 text-right font-numeric whitespace-nowrap tabular-nums">{value === null ? budgets.notYet : formatMoney(value)}</td>;
}

function Gap({ actual, budget, riseIsGood }: { actual: number | null; budget: number; riseIsGood: boolean }) {
  if (actual === null) return <td className="px-3 py-2.5 text-right text-muted-foreground">{budgets.notYet}</td>;
  const gap = Math.round((actual - budget) * 100) / 100;
  const tone = gap === 0 ? "text-muted-foreground" : gap > 0 === riseIsGood ? "text-success" : "text-destructive";
  return (
    <td className={cn("px-3 py-2.5 text-right font-numeric whitespace-nowrap tabular-nums", tone)}>
      {gap > 0 ? "+" : gap < 0 ? "−" : ""}
      {formatMoney(Math.abs(gap))}
    </td>
  );
}

function Legend({ colour, label, dashed = false }: { colour: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("block h-0 w-4 border-t-2", dashed && "border-dashed")} style={{ borderColor: colour }} />
      {label}
    </span>
  );
}

/** The scenario's changes in words, from what it was saved with */
function Assumptions({ scenarios, start }: { scenarios: WhatIfScenarios; start: string }) {
  const s = scenarios as {
    new_branch?: { start_in_days: number; expected_monthly_revenue: number; monthly_fixed_costs: number; setup_cost?: number };
    supplier_price_rise?: { pct: number; start_in_days: number };
    sales_drop?: { pct: number; start_in_days: number; duration_days?: number | null };
  };
  const items: string[] = [];
  if (s.new_branch) {
    items.push(
      fill(budgets.newBranch, {
        date: dayText(addDays(start, s.new_branch.start_in_days)),
        sales: formatMoney(s.new_branch.expected_monthly_revenue),
        costs: formatMoney(s.new_branch.monthly_fixed_costs),
        setup: formatMoney(s.new_branch.setup_cost ?? 0),
      }),
    );
  }
  if (s.supplier_price_rise) items.push(fill(budgets.supplierRise, { pct: s.supplier_price_rise.pct, date: dayText(addDays(start, s.supplier_price_rise.start_in_days)) }));
  if (s.sales_drop) {
    const date = dayText(addDays(start, s.sales_drop.start_in_days));
    items.push(
      s.sales_drop.duration_days
        ? fill(budgets.salesDropFor, { pct: s.sales_drop.pct, date, days: s.sales_drop.duration_days })
        : fill(budgets.salesDrop, { pct: s.sales_drop.pct, date }),
    );
  }
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border bg-card p-5 print:break-inside-avoid">
      <h2 className="text-base font-semibold">{budgets.assumptionsTitle}</h2>
      <ul className="list-disc pl-5 text-sm text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
