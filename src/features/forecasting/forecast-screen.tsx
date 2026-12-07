"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SlidersHorizontalIcon, SparklesIcon } from "lucide-react";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { useSelection } from "@/lib/branch-selection";
import { formatTime } from "@/lib/format";
import { canAccess } from "@/lib/permissions";
import { phnomPenhDay } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { loadForecastAction, type ForecastView } from "./actions";
import { shared } from "./reuse";
import { fill, header, level, loadError, managerOnly, notEnough } from "./content";
import { DEFAULT_HORIZON, HORIZONS, addDays, horizonTo } from "./forecast-math";
import { ForecastSkeleton, ManagerNotice, NotEnoughData, WhatIfTab } from "./other-states";
import { OverviewTab, dayText, scopeName } from "./overview-tab";
import { RangeControl, type Range } from "./range-control";
import { RevenueTab } from "./revenue-tab";

const TABS = ["overview", "revenue", "what-if"] as const;
type Tab = (typeof TABS)[number];

type Load = { key: string; status: "loading" } | { key: string; status: "ready"; view: ForecastView } | { key: string; status: "error"; message: string };

/** The range from the URL: `?to=YYYY-MM-DD` (custom) or `?days=60|90` (30 is the default, so it isn't written) */
function rangeOf(params: URLSearchParams, today: string): Range {
  const to = params.get("to");
  const custom = to ? horizonTo(today, to) : null;
  if (to && custom !== null) return { kind: "custom", to, days: custom };
  const days = HORIZONS.find((n) => String(n) === params.get("days")) ?? DEFAULT_HORIZON;
  return { kind: "preset", days };
}

const tabLink = "relative -mb-px inline-flex h-11 items-center border-b-2 border-transparent px-1 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-primary";

export function ForecastScreen() {
  const user = useCurrentUser();
  if (user !== null && !canAccess(user, "forecasting")) {
    return (
      <div className="flex flex-col gap-6">
        <Heading subtitle={managerOnly.subtitle} />
        <ManagerNotice branch={null} />
      </div>
    );
  }
  return <OwnerForecast />;
}

function Heading({ subtitle, badges, actions }: { subtitle?: React.ReactNode; badges?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-3">
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {header.title}
          </h1>
          {badges}
        </div>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

function OwnerForecast() {
  const root = useFocusOnArrival();
  const view = useView();
  const selection = useSelection();
  const today = phnomPenhDay(new Date());
  const range = rangeOf(new URLSearchParams(view.params.toString()), today);
  const tab: Tab = TABS.find((t) => t === view.params.get("tab")) ?? "overview";
  const key = `${range.days}|${selection.branch_id ?? "all"}`;
  const [load, setLoad] = useState<Load>({ key, status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const current: Load = load.key === key ? load : { key, status: "loading" };

  useEffect(() => {
    let active = true;
    void shared(`forecast|${key}|${attempt}`, () => loadForecastAction({ horizon: range.days, branch_id: selection.branch_id })).then((res) => {
      if (!active) return;
      setLoad(res.ok ? { key, status: "ready", view: res.view } : { key, status: "error", message: res.message });
    });
    return () => {
      active = false;
    };
  }, [key, range.days, selection.branch_id, attempt]);

  const setRange = (next: Range) =>
    view.set(next.kind === "custom" ? { to: next.to, days: null } : { days: next.days === DEFAULT_HORIZON ? null : String(next.days), to: null });
  const tabHref = (t: Tab) => {
    const params = new URLSearchParams(view.params.toString());
    if (t === "overview") params.delete("tab");
    else params.set("tab", t);
    const query = params.toString();
    return query ? `/forecasting?${query}` : "/forecasting";
  };

  const ready = current.status === "ready" && current.view.status === "READY" ? current.view : null;
  const badges = ready ? (
    <>
      <span className="inline-flex h-6 items-center gap-1 rounded-full bg-accent px-2.5 text-xs font-semibold text-accent-foreground">
        <SparklesIcon aria-hidden="true" className="size-3" />
        {header.predicted}
      </span>
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-muted px-2.5 text-xs font-medium text-foreground">
        <span aria-hidden="true" className={cn("size-1.5 rounded-full", ready.reliability.level === "HIGH" ? "bg-success" : ready.reliability.level === "MEDIUM" ? "bg-primary" : "bg-chart-3")} />
        {fill(header.reliability, { level: level[ready.reliability.level] })}
      </span>
    </>
  ) : null;
  const subtitle = ready
    ? fill(header.subtitle, {
        from: dayText(ready.forecast[0]?.date ?? today),
        to: dayText(ready.forecast.at(-1)?.date ?? addDays(today, ready.horizon - 1)),
        time: formatTime(ready.run_at),
        scope: scopeName(ready) ?? header.allBranches,
      })
    : current.status === "ready" && current.view.status === "NOT_ENOUGH_DATA"
      ? notEnough.subtitle
      : undefined;
  const notEnoughView = current.status === "ready" && current.view.status === "NOT_ENOUGH_DATA" ? current.view : null;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <Heading
        badges={badges}
        subtitle={subtitle}
        actions={
          notEnoughView ? null : (
            <>
              <RangeControl key={range.kind === "custom" ? range.to : "preset"} range={range} today={today} onChange={setRange} />
              <Link href="/forecasting/scenarios/new" className={cn(buttonVariants(), "h-11 gap-2 px-4")}>
                <SlidersHorizontalIcon aria-hidden="true" className="size-4" />
                {header.whatIf}
              </Link>
            </>
          )
        }
      />
      {notEnoughView ? null : (
        <nav aria-label={header.title} className="flex gap-6 border-b">
          {TABS.map((t) => (
            <Link key={t} href={tabHref(t)} scroll={false} replace aria-current={t === tab ? "page" : undefined} className={tabLink}>
              {header.tabs[t === "what-if" ? "whatIf" : t]}
            </Link>
          ))}
        </nav>
      )}
      {/* The What-if tab works from saved budgets, not this forecast: it shows (and stays mounted) whether the
          forecast is loading, ready or failed, so it loads its budgets once */}
      {tab === "what-if" && !notEnoughView ? (
        <WhatIfTab />
      ) : current.status === "loading" ? (
        <ForecastSkeleton />
      ) : current.status === "error" ? (
        <section className="rounded-xl border bg-card">
          <EmptyState title={current.message || loadError.forecast}>
            <Button
              type="button"
              variant="outline"
              className="h-10 px-4"
              onClick={() => {
                setLoad({ key, status: "loading" });
                setAttempt((n) => n + 1);
              }}
            >
              {loadError.tryAgain}
            </Button>
          </EmptyState>
        </section>
      ) : notEnoughView ? (
        <NotEnoughData view={notEnoughView} />
      ) : ready ? (
        <div className="app-stagger flex flex-col gap-4">
          {tab === "overview" ? <OverviewTab view={ready} /> : <RevenueTab view={ready} />}
        </div>
      ) : null}
    </div>
  );
}
