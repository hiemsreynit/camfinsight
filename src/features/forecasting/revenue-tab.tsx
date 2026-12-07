"use client";

import { useEffect, useState } from "react";
import { ArrowUpRightIcon, BarChart3Icon, TargetIcon, TrendingUpIcon, TriangleAlertIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { loadBranchForecastsAction, type BranchForecast, type ForecastView } from "./actions";
import { fill, loadError, overview, revenue } from "./content";
import { daysBetween, monthlyTotals } from "./forecast-math";
import { AssumptionsPanel, ForecastChartPanel, dayText } from "./overview-tab";
import { FILL, InfoList, InfoRow, Panel } from "./parts";

type Ready = Extract<ForecastView, { status: "READY" }>;
type BranchState = { horizon: number; status: "loading" } | { horizon: number; status: "ready"; rows: BranchForecast[] } | { horizon: number; status: "error"; message: string };

function MonthCards({ view }: { view: Ready }) {
  const months = monthlyTotals(view.forecast);
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {months.map((m) => {
        const whole = m.days === daysBetween(`${m.month}-01`, m.last) && m.first.endsWith("-01");
        return (
          <KpiCard
            key={m.month}
            label={whole ? formatMonth(m.month) : fill(revenue.partMonth, { from: String(Number(m.first.slice(8))), to: dayText(m.last) })}
            value={<Money amount={m.p50} className="text-3xl font-semibold" />}
            unit="USD"
            keepFigure
            icon={<TrendingUpIcon />}
          >
            <p className="text-sm text-muted-foreground">{fill(overview.likely, { low: formatMoney(m.p10), high: formatMoney(m.p90) })}</p>
          </KpiCard>
        );
      })}
      <KpiCard label={fill(revenue.total, { n: view.horizon })} value={<Money amount={view.totals.p50} className="text-3xl font-semibold" />} unit="USD" keepFigure icon={<BarChart3Icon />}>
        <p className="text-sm text-muted-foreground">{fill(overview.likely, { low: formatMoney(view.totals.p10), high: formatMoney(view.totals.p90) })}</p>
      </KpiCard>
    </div>
  );
}

function BranchTable({ horizon }: { horizon: number }) {
  const [state, setState] = useState<BranchState>({ horizon, status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const current: BranchState = state.horizon === horizon ? state : { horizon, status: "loading" };

  useEffect(() => {
    let active = true;
    void loadBranchForecastsAction({ horizon }).then((res) => {
      if (!active) return;
      setState(res.ok ? { horizon, status: "ready", rows: res.rows } : { horizon, status: "error", message: res.message });
    });
    return () => {
      active = false;
    };
  }, [horizon, attempt]);

  return (
    <Panel title={fill(revenue.byBranch, { n: horizon })} text={revenue.byBranchText} className="lg:col-span-2" bodyClassName="-mx-5 -mb-5 overflow-x-auto">
      {current.status === "loading" ? (
        <div aria-busy="true" className="flex flex-col gap-2 px-5 pb-5">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : current.status === "error" ? (
        <EmptyState title={current.message || loadError.branches}>
          <Button
            type="button"
            variant="outline"
            className="h-10 px-4"
            onClick={() => {
              setState({ horizon, status: "loading" });
              setAttempt((n) => n + 1);
            }}
          >
            {loadError.tryAgain}
          </Button>
        </EmptyState>
      ) : current.rows.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-muted-foreground">{revenue.noBranches}</p>
      ) : (
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="border-y bg-muted/50 text-left text-xs font-medium text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-medium">
                {revenue.branch}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {fill(revenue.recorded, { n: horizon })}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {fill(revenue.expected, { n: horizon })}
              </th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">
                {revenue.likely}
              </th>
            </tr>
          </thead>
          <tbody>
            {current.rows.map((row) => (
              <tr key={row.branch_id} className="border-b last:border-b-0">
                <th scope="row" className="px-5 py-3 text-left font-normal">
                  <span className="block font-medium">{row.name}</span>
                  <span className="block text-xs text-muted-foreground">{fill(revenue.historyDays, { n: row.history_days })}</span>
                </th>
                <td className="px-3 py-3 text-right font-numeric tabular-nums">{formatMoney(row.recorded, "USD", { symbol: false })}</td>
                <td className="px-3 py-3 text-right font-numeric font-medium tabular-nums text-primary">
                  {row.expected ? formatMoney(row.expected.p50, "USD", { symbol: false }) : <span className="font-sans font-normal text-muted-foreground">{revenue.tooLittle}</span>}
                </td>
                <td className="px-5 py-3 text-right font-numeric tabular-nums text-muted-foreground">
                  {row.expected ? `${formatMoney(row.expected.p10, "USD", { symbol: false })} – ${formatMoney(row.expected.p90, "USD", { symbol: false })}` : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function ReadingPanel() {
  return (
    <Panel title={revenue.readingTitle} text={revenue.readingText} bodyClassName={FILL}>
      <InfoList>
        <InfoRow icon={<ArrowUpRightIcon />} title={revenue.p90} text={revenue.p90Text} />
        <InfoRow icon={<TargetIcon />} title={revenue.p50} text={revenue.p50Text} />
        <InfoRow icon={<TriangleAlertIcon />} title={revenue.p10} text={revenue.p10Text} />
      </InfoList>
    </Panel>
  );
}

export function RevenueTab({ view }: { view: Ready }) {
  return (
    <>
      <MonthCards view={view} />
      <div className="grid gap-4 lg:grid-cols-3">
        <ForecastChartPanel view={view} />
        <AssumptionsPanel view={view} />
        <BranchTable horizon={view.horizon} />
        <ReadingPanel />
      </div>
    </>
  );
}
