"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ChartNoAxesColumnIcon, ClockIcon, RotateCwIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney, NO_FIGURE } from "@/lib/money";
import { formatDayMonth } from "@/lib/format";
import { useView } from "@/lib/use-view";
import { branchList, compare, details, fill } from "../content";
import { COMPARE_RANGES, RANGE_PARAM, type DailyPoint, compareRangeOf, type CompareRange } from "../branch-figures-data";
import { CompareTable, DailyTable } from "./chart-tables";
import type { DailySeries } from "./daily-chart";
import { getBranchIncomeSpendingAction, getCompareBranchesAction, type BranchComparisonData } from "../actions";

const tabsListClass = "group-data-horizontal/tabs:h-12 w-full sm:w-auto";
const tabClass = "h-[calc(100%-1px)] min-h-10 px-1.5 text-xs sm:px-2 sm:text-sm";

const CompareChart = dynamic(() => import("./compare-chart"), { ssr: false, loading: () => <ChartSkeleton /> });
const DailyChart = dynamic(() => import("./daily-chart"), { ssr: false, loading: () => <ChartSkeleton /> });

function ChartSkeleton() {
  return <Skeleton className="h-72 w-full rounded-lg" />;
}

function LegendItem({ colour, children }: { colour: string; children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: colour }} />
      {children}
    </span>
  );
}

/** Compare branches using the backend comparison response; the selected range is kept in the URL. */
export function CompareSection() {
  const view = useView();
  const range = compareRangeOf(view.params.get(RANGE_PARAM));
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${range}:${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; data: BranchComparisonData } | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getCompareBranchesAction(range).then((res) => {
      if (!active) return;
      if (res.ok) {
        setLoaded({ key: requestKey, data: res.data });
        setErrorKey(null);
      } else setErrorKey(requestKey);
    }).catch(() => {
      if (active) setErrorKey(requestKey);
    });
    return () => {
      active = false;
    };
  }, [range, requestKey]);

  const current = loaded?.key === requestKey ? loaded.data : null;
  const loadError = errorKey === requestKey;
  const data = current ?? { period: "", rows: [] };
  const labels: Record<CompareRange, string> = { october: compare.october, "last-3-months": compare.last3Months, "year-to-date": compare.yearToDate };
  return (
    <section data-slot="compare-region" aria-labelledby="compare-title" className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 id="compare-title" className="text-base font-semibold">
            {compare.title}
          </h2>
          {current ? <p className="text-sm text-muted-foreground">{fill(compare.subtitle, { period: data.period })}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-3">
            <LegendItem colour="var(--chart-1)">{compare.revenue}</LegendItem>
            <LegendItem colour="var(--chart-expense)">{compare.expenses}</LegendItem>
          </div>
          <Tabs value={range} onValueChange={(next) => view.set({ [RANGE_PARAM]: next === "october" ? null : String(next) })}>
            <TabsList className={tabsListClass}>
              {COMPARE_RANGES.map((value) => (
                <TabsTrigger key={value} value={value} className={tabClass}>
                  {labels[value]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>
      {loadError ? (
        <EmptyState className="rounded-lg border border-dashed py-10" icon={<ChartNoAxesColumnIcon />} title={details.compareFailedTitle} text={details.chartFailedText}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setAttempt((value) => value + 1)}>
            <RotateCwIcon aria-hidden="true" />
            {details.chartRetry}
          </Button>
        </EmptyState>
      ) : !current ? (
        <div role="status" aria-label={details.compareLoading}>
          <ChartSkeleton />
        </div>
      ) : (
        <>
          <CompareTable
            caption={compare.title}
            columns={{ branch: branchList.columnBranch, revenue: branchList.columnRevenue, expenses: branchList.columnExpenses }}
            rows={data.rows}
          />
          <div data-slot="compare-chart-body">
            <CompareChart rows={data.rows} labels={{ revenue: compare.revenue, expenses: compare.expenses }} />
          </div>
        </>
      )}
    </section>
  );
}

export function DailyChartSection({ branch_id }: { branch_id: string }) {
  const [series, setSeries] = useState<DailySeries>("revenue");
  const [points, setPoints] = useState<DailyPoint[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "new">("loading");
  const [loadedBranchId, setLoadedBranchId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getBranchIncomeSpendingAction(branch_id).then((result) => {
      if (!active) return;
      setLoadedBranchId(branch_id);
      if (!result.ok) {
        // finance-service caches a business's branches for 10 minutes, so it refuses a branch created a moment ago
        setStatus(result.code === "BRANCH_ACCESS_DENIED" ? "new" : "error");
        return;
      }
      setPoints(result.data.points.map((point) => ({ date: point.period, revenue: point.income, expenses: point.spending, net_profit: point.net })));
      setStatus("ready");
    }).catch(() => {
      if (active) setStatus("error");
    });
    return () => { active = false; };
  }, [branch_id, attempt]);
  const retry = () => {
    setStatus("loading");
    setLoadedBranchId(null);
    setAttempt((value) => value + 1);
  };
  const names: Record<DailySeries, string> = { revenue: details.tabRevenue, expenses: details.tabExpenses, net_profit: details.tabNetProfit };
  const total = points?.reduce((sum, point) => sum + point[series], 0) ?? null;
  const dayLabel = (date: string) => date ? formatDayMonth(date) : "";
  return (
    <section data-slot="daily-chart-region" aria-labelledby="daily-title" className="@container flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-col gap-3 @xl:flex-row @xl:items-start @xl:justify-between">
        <div>
          <h2 id="daily-title" className="text-base font-semibold">
            {details.chartTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{details.chartSubtitle}</p>
        </div>
      </div>
      {loadedBranchId !== branch_id ? (
        <div role="status" aria-label={details.chartLoading}>
          <ChartSkeleton />
        </div>
      ) : null}
      {loadedBranchId === branch_id && (status === "error" || status === "new") ? (
        <EmptyState
          className="rounded-lg border border-dashed py-10"
          icon={status === "new" ? <ClockIcon /> : <ChartNoAxesColumnIcon />}
          title={status === "new" ? details.chartNewTitle : details.chartFailedTitle}
          text={status === "new" ? details.chartNewText : details.chartFailedText}
        >
          <Button type="button" variant="outline" className="h-10 px-4" onClick={retry}>
            <RotateCwIcon aria-hidden="true" />
            {status === "new" ? details.chartCheckAgain : details.chartRetry}
          </Button>
        </EmptyState>
      ) : null}
      {loadedBranchId === branch_id && status === "ready" ? <>
        {/* The figure on the left, the measure switch beside it on the right (stacked on a narrow card) */}
        <div className="flex flex-col gap-3 @lg:flex-row @lg:items-start @lg:justify-between">
          <div className="flex flex-col gap-1">
            <span className="text-sm text-muted-foreground">{names[series]}</span>
            <span data-slot="daily-total" className="font-numeric text-3xl font-semibold tabular-nums">{total === null ? NO_FIGURE : formatMoney(total)}</span>
          </div>
          <Tabs value={series} onValueChange={(next) => setSeries(next as DailySeries)}>
            <TabsList className="group-data-horizontal/tabs:h-10 w-full sm:w-auto">
              {(Object.keys(names) as DailySeries[]).map((value) => <TabsTrigger key={value} value={value} className="h-[calc(100%-1px)] min-h-8 px-3 text-xs sm:text-sm">{names[value]}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        </div>
        {points?.length ? (
          <>
            <DailyTable caption={details.chartTitle} column={names[series]} points={points} value={(point) => point[series]} dayLabel={dayLabel} />
            <div data-slot="daily-chart-body"><DailyChart points={points} series={series} label={names[series]} dayLabel={dayLabel} /></div>
          </>
        ) : (
          <EmptyState className="rounded-lg border border-dashed py-10" icon={<ChartNoAxesColumnIcon />} title={details.chartEmptyTitle} text={details.chartEmptyText} />
        )}
      </> : null}
    </section>
  );
}
