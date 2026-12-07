"use client";

import dynamic from "next/dynamic";
import { BarChart3Icon, Building2Icon, CalendarDaysIcon, CalendarRangeIcon, FileTextIcon, PackageIcon, ShieldCheckIcon, TargetIcon, TrendingDownIcon, TrendingUpIcon, TriangleAlertIcon } from "lucide-react";
import { ChangeIndicator } from "@/components/shared/change-indicator";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatList } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { ForecastView } from "./actions";
import { fill, header, level, overview, plans } from "./content";
import { QUIET_DAYS_WARNING, holidaysIn, lastIncome, peakWeek, strongWeekdays, trendOf, weeklyChart } from "./forecast-math";
import { FILL, InfoList, InfoRow, Panel } from "./parts";
import { WeeklyTable, peakText } from "./weekly-chart";

const WeeklyChart = dynamic(() => import("./weekly-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-lg" /> });

const WEEKDAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
const PLAN_ICONS = { "new-branch": <Building2Icon />, supplier: <PackageIcon />, "sales-drop": <TrendingDownIcon /> } as const;
export const dayText = (day: string) => formatDate(`${day}T12:00:00+07:00`);

type Ready = Extract<ForecastView, { status: "READY" }>;

export function scopeName(view: Ready): string | null {
  return view.branch_id ? (view.branches.find((b) => b.branch_id === view.branch_id)?.name ?? null) : null;
}

export function ExpectedCard({ view }: { view: Ready }) {
  return (
    <KpiCard
      label={fill(overview.expected, { n: view.horizon })}
      value={<Money amount={view.totals.p50} className="text-3xl font-semibold" />}
      unit="USD"
      keepFigure
      icon={<TrendingUpIcon />}
    >
      <p className="text-sm text-muted-foreground">{fill(overview.likely, { low: formatMoney(view.totals.p10), high: formatMoney(view.totals.p90) })}</p>
      {view.growth_pct !== null ? (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <ChangeIndicator change={view.growth_pct} />
          {fill(overview.vsBefore, { n: view.horizon })}
        </p>
      ) : null}
    </KpiCard>
  );
}

export function ForecastChartPanel({ view }: { view: Ready }) {
  const points = weeklyChart(view.history, view.forecast);
  const peak = peakWeek(points);
  const scope = scopeName(view) ?? header.allBranches;
  return (
    <Panel title={overview.chartTitle} text={fill(overview.chartText, { scope })} className="lg:col-span-2">
      <div className="mb-3 flex flex-wrap gap-4 text-sm text-muted-foreground" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="block h-0 w-4 border-t-2 border-chart-1" />
          {overview.recorded}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="block h-0 w-4 border-t-2 border-dashed border-chart-1" />
          {overview.expectedLine}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="block size-3 rounded-sm bg-chart-1/20" />
          {overview.likelyRange}
        </span>
        {peak ? <span className="ml-auto rounded-md bg-foreground px-2 py-0.5 text-xs font-medium text-background">{peakText(peak)}</span> : null}
      </div>
      <WeeklyChart points={points} peak={peak} />
      <WeeklyTable points={points} />
    </Panel>
  );
}

export function AssumptionsPanel({ view }: { view: Ready }) {
  const trend = trendOf(view.growth_pct ?? 0);
  const pct = Math.abs(Math.round(view.growth_pct ?? 0));
  const holidays = holidaysIn(view.forecast);
  const strong = strongWeekdays(view.history);
  const last = lastIncome(view.history);
  const quiet = last && last.quiet_days >= QUIET_DAYS_WARNING ? last : null;
  return (
    <Panel title={overview.assumesTitle} badge={<span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{overview.ai}</span>} bodyClassName={FILL}>
      <InfoList>
        {quiet ? (
          <InfoRow
            icon={<TriangleAlertIcon />}
            title={fill(overview.quietTitle, { date: dayText(quiet.date) })}
            text={fill(overview.quietText, { n: quiet.quiet_days })}
          />
        ) : null}
        <InfoRow
          icon={trend === "decline" ? <TrendingDownIcon /> : <TrendingUpIcon />}
          title={trend === "steady" ? overview.steady : trend === "growth" ? overview.growth : overview.decline}
          text={fill(trend === "steady" ? overview.steadyText : trend === "growth" ? overview.growthText : overview.declineText, { pct, n: view.horizon })}
        />
        <InfoRow
          icon={<CalendarDaysIcon />}
          title={holidays.length ? overview.holidays : overview.noHolidays}
          text={holidays.length ? fill(overview.holidaysText, { list: formatList(holidays.slice(0, 3).map((h) => h.name)) }) : overview.noHolidaysText}
        />
        <InfoRow icon={<FileTextIcon />} title={overview.weekdays} text={strong.length ? fill(overview.weekdaysText, { days: formatList(strong.map((w) => WEEKDAYS[w])) }) : overview.evenWeek} />
        <InfoRow icon={<TriangleAlertIcon />} title={overview.basis} text={overview.basisText} />
      </InfoList>
    </Panel>
  );
}

export function ReliabilityPanel({ view }: { view: Ready }) {
  const backtest = view.reliability.backtest;
  const weakest = view.branch_id === null ? [...view.branches].filter((b) => b.days > 0).sort((a, b) => a.days - b.days)[0] : undefined;
  const weak = weakest && weakest.days < view.history_days * 0.5 ? weakest : undefined;
  return (
    <Panel title={overview.reliabilityTitle} text={overview.reliabilityText} className="lg:col-span-2" bodyClassName={FILL}>
      <InfoList>
        <InfoRow
          icon={<ShieldCheckIcon />}
          title={overview.levelRow}
          text={backtest ? fill(overview.levelText, { error: Math.round(backtest.wape_pct) }) : view.reliability.reasons[0]}
          value={level[view.reliability.level]}
        />
        <InfoRow
          icon={<TrendingUpIcon />}
          title={overview.accuracy}
          text={backtest ? fill(overview.accuracyText, { folds: backtest.folds, window: backtest.window_days }) : overview.noBacktestText}
          value={backtest ? `${Math.round(backtest.accuracy_pct)}%` : overview.noBacktest}
        />
        {backtest ? (
          <InfoRow
            icon={<TargetIcon />}
            title={overview.coverage}
            text={fill(overview.coverageText, { pct: Math.round(backtest.interval_coverage_pct) })}
            value={`${Math.round(backtest.interval_coverage_pct)}%`}
          />
        ) : null}
        {backtest ? (
          <InfoRow
            icon={<BarChart3Icon />}
            title={overview.baseline}
            text={fill(overview.baselineText, { ai: Math.round(backtest.wape_pct), simple: Math.round(backtest.baseline_wape_pct) })}
            value={backtest.beats_baseline ? overview.baselineWins : overview.baselineLoses}
          />
        ) : null}
        <InfoRow
          icon={<CalendarRangeIcon />}
          title={overview.history}
          text={weak ? fill(overview.historyBranch, { n: view.history_days, branch: weak.name, days: weak.days }) : fill(overview.historyText, { n: view.history_days })}
          value={fill(overview.historyValue, { n: view.history_days })}
        />
      </InfoList>
    </Panel>
  );
}

export function PlanPanel() {
  return (
    <Panel title={overview.planTitle} text={overview.planText} bodyClassName={FILL}>
      <InfoList>
        {plans.map((p) => (
          <InfoRow key={p.preset} icon={PLAN_ICONS[p.preset]} title={p.title} text={p.text} href={`/forecasting/scenarios/new?preset=${p.preset}`} linkLabel={overview.try} />
        ))}
      </InfoList>
    </Panel>
  );
}

export function OverviewTab({ view }: { view: Ready }) {
  return (
    <>
      <ExpectedCard view={view} />
      <div className="grid gap-4 lg:grid-cols-3">
        <ForecastChartPanel view={view} />
        <AssumptionsPanel view={view} />
        <ReliabilityPanel view={view} />
        <PlanPanel />
      </div>
    </>
  );
}
