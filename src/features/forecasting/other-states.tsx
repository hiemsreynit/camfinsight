"use client";

import { KpiRowSkeleton } from "@/components/shared/kpi-card";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightIcon, BarChart3Icon, Building2Icon, FileUpIcon, PlugIcon, ReceiptTextIcon, SlidersHorizontalIcon, TrendingDownIcon, TriangleAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { loadBudgetsOverviewAction, type ForecastView } from "./actions";
import { BudgetOverview } from "./budget-overview";
import { shared } from "./reuse";
import { fill, managerOnly, notEnough, plans, whatIfTab } from "./content";
import { addDays } from "./forecast-math";
import { dayText } from "./overview-tab";
import { BudgetsPanel } from "./budgets-panel";
import { FILL, InfoList, InfoRow, Panel } from "./parts";

type NotEnough = Extract<ForecastView, { status: "NOT_ENOUGH_DATA" }>;

const actionLink = "flex items-center gap-3 rounded-lg border p-3 hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

export function NotEnoughData({ view }: { view: NotEnough }) {
  const pct = Math.min(100, Math.round((view.history_days / view.required_days) * 100));
  const unlockOn = addDays(view.today, Math.max(view.required_days - view.history_days, 1));
  const max = Math.max(...view.recorded.map((p) => p.amount), 1);
  const links = [
    { href: "/banking/import", icon: <FileUpIcon />, title: notEnough.importStatements, text: notEnough.importStatementsText },
    { href: "/settings/integrations/shopify", icon: <PlugIcon />, title: notEnough.connectShopify, text: notEnough.connectShopifyText },
    { href: "/items/sales/new", icon: <ReceiptTextIcon />, title: notEnough.recordSales, text: notEnough.recordSalesText },
  ];
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <section className="flex flex-col gap-6 rounded-xl border bg-card p-6 lg:col-span-2">
        <EmptyState
          icon={<BarChart3Icon />}
          title={notEnough.title}
          text={fill(notEnough.text, { required: view.required_days, days: view.history_days })}
          className="py-6"
        >
          <Link href="/banking/import" className={cn(buttonVariants(), "h-10 px-4")}>
            {notEnough.importStatements}
          </Link>
        </EmptyState>
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-sm">
            <span className="font-medium">{notEnough.progress}</span>
            <span className="text-muted-foreground">{fill(notEnough.progressValue, { days: view.history_days, required: view.required_days })}</span>
          </div>
          <div role="progressbar" aria-label={notEnough.progress} aria-valuemin={0} aria-valuemax={view.required_days} aria-valuenow={view.history_days} className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">{fill(notEnough.unlock, { date: dayText(unlockOn) })}</p>
        </div>
      </section>
      <div className="flex flex-col gap-4">
        <Panel title={notEnough.doTitle}>
          <ul className="flex flex-col gap-2">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className={actionLink}>
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-4">
                    {l.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{l.title}</span>
                    <span className="block text-sm text-muted-foreground">{l.text}</span>
                  </span>
                  <ArrowRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        {view.recorded.length > 0 ? (
          <Panel title={notEnough.recordedTitle} text={`${dayText(view.recorded[0].date)} – ${dayText(view.recorded.at(-1)!.date)} · ${notEnough.recordedText}`}>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">{notEnough.revenue}</dt>
                <dd className="font-numeric font-medium tabular-nums">{formatMoney(view.revenue)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{notEnough.expenses}</dt>
                <dd className="font-numeric font-medium tabular-nums">{formatMoney(view.expenses)}</dd>
              </div>
            </dl>
            <p className="mt-4 mb-2 text-sm text-muted-foreground">{notEnough.daily}</p>
            <ol aria-label={notEnough.daily} className="flex h-24 items-end gap-1">
              {view.recorded.map((p) => (
                <li key={p.date} title={`${dayText(p.date)}: ${formatMoney(p.amount)}`} className="flex-1 rounded-t bg-primary" style={{ height: `${Math.max(4, (p.amount / max) * 100)}%` }}>
                  <span className="sr-only">{`${dayText(p.date)}: ${formatMoney(p.amount)}`}</span>
                </li>
              ))}
            </ol>
          </Panel>
        ) : null}
      </div>
    </div>
  );
}

export function ManagerNotice({ branch }: { branch: string | null }) {
  return (
    <section className="rounded-xl border bg-card">
      <EmptyState icon={<TriangleAlertIcon />} title={managerOnly.title} text={fill(managerOnly.text, { branch: branch ?? managerOnly.yourBranch })} className="py-14">
        <Link href="/dashboard" className={cn(buttonVariants(), "h-10 px-4")}>
          {managerOnly.dashboard}
        </Link>
      </EmptyState>
    </section>
  );
}

const PLAN_ICONS = { "new-branch": <Building2Icon />, supplier: <ReceiptTextIcon />, "sales-drop": <TrendingDownIcon /> } as const;

type Overview = Extract<Awaited<ReturnType<typeof loadBudgetsOverviewAction>>, { ok: true }>;

/** Once a target budget is saved, the tab tracks it (Figma 13.10); before that, it offers the changes to try */
export function WhatIfTab() {
  const [overview, setOverview] = useState<{ status: "loading" } | { status: "ready"; data: Overview } | { status: "error" }>({ status: "loading" });
  useEffect(() => {
    let active = true;
    void shared("budgets-overview", loadBudgetsOverviewAction).then((res) => {
      if (active) setOverview(res.ok ? { status: "ready", data: res } : { status: "error" });
    });
    return () => {
      active = false;
    };
  }, []);
  if (overview.status === "loading") return <WhatIfSkeleton />;
  if (overview.status === "ready" && overview.data.budgets.length > 0) {
    const { today, budgets: list, current, previous } = overview.data;
    return <BudgetOverview today={today} list={list} current={current} previous={previous} />;
  }
  return <PlanChanges />;
}

function WhatIfSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <KpiRowSkeleton />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-xl lg:col-span-2" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}

/** No budget yet (or the list couldn't be read: its panel says so and offers a retry) */
function PlanChanges() {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Panel title={whatIfTab.title} text={whatIfTab.text} className="lg:col-span-2">
        <ul className="grid gap-3 sm:grid-cols-2">
          {[...plans, { preset: "", title: whatIfTab.blank, text: whatIfTab.blankText }].map((p) => (
            <li key={p.preset || "blank"}>
              <Link href={p.preset ? `/forecasting/scenarios/new?preset=${p.preset}` : "/forecasting/scenarios/new"} className={cn(actionLink, "h-full p-4")}>
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-5">
                  {p.preset ? PLAN_ICONS[p.preset as keyof typeof PLAN_ICONS] : <SlidersHorizontalIcon />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{p.title}</span>
                  <span className="block text-sm text-muted-foreground">{p.text}</span>
                </span>
                <ArrowRightIcon aria-hidden="true" className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title={whatIfTab.howTitle} bodyClassName={FILL}>
        <InfoList>
          {whatIfTab.how.map((h, i) => (
            <InfoRow key={h.title} icon={<span className="text-sm font-semibold">{i + 1}</span>} title={h.title} text={h.text} />
          ))}
        </InfoList>
      </Panel>
      <BudgetsPanel />
    </div>
  );
}

export function ForecastSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-36 w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-96 rounded-xl lg:col-span-2" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}
