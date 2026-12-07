"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRightIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { branchManagerOf } from "@/lib/branch-helpers";
import { cn } from "@/lib/utils";
import type { Insight, ReportText } from "./ai-text";

import { InsightCard } from "./insight-card";
import { fill, summary as t } from "./content";
import { axisTicks, compactMoney, daysIn, margin, monthName, monthShort, monthYear, wholeAmountText } from "./figures";
import type { ReportTab } from "./report-header";
import type { Version } from "./report-rows";
import { branchRevenueFor, dailyFor, expenseCategoriesFor, figuresForMonth, hasOpenItem, OPEN_ITEM_BRANCH, scopeName, topItemsFor, monthFigures } from "./report-data";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";

type BranchRow = { id: string; name: string; isMain?: boolean; revenue: number | null; expenses: number | null; net_profit: number | null };

/**
 * A branch's figures for the month: from its own report when one was generated, otherwise its revenue from the
 * all-branches report (its expenses and profit are then unknown and show as "—", never NaN).
 */
function branchRow(b: { branch_id: string; branch_name: string; is_main_branch?: boolean }, month: string): BranchRow {
  const own = figuresForMonth(b.branch_id, month as Parameters<typeof figuresForMonth>[1]);
  return {
    id: b.branch_id,
    name: b.branch_name || scopeName(b.branch_id),
    isMain: b.is_main_branch,
    revenue: own?.revenue ?? branchRevenueFor(month, b.branch_id),
    expenses: own?.expenses ?? null,
    net_profit: own?.net_profit ?? null,
  };
}

const DailyChart = dynamic(() => import("./charts/daily-chart"), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-lg" /> });

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
      <span className="block h-full rounded-full bg-primary" style={{ width: `${max === 0 ? 0 : (value / max) * 100}%` }} />
    </span>
  );
}

function Card({ id, title, sub, children, className }: { id: string; title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section data-slot={id} aria-label={title} className={cn("flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5", className)}>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function SummaryLower({ reports, version }: { reports: Reports; version: Version; text: ReportText; onTab: (tab: ReportTab) => void }) {
  const { currency, rate, money } = reports;
  const { month, scope } = version;
  const all = scope === ALL_SCOPE;
  const scopeText = all ? "all branches" : scopeName(scope);
  const monthText = monthName(month);
  const points = dailyFor(scope, month)!;
  const top = topItemsFor(scope, month)!;
  const expenseCategories = expenseCategoriesFor(scope, month);
  const figures = monthFigures[scope][month];
  const maxCategory = Math.max(0, ...(expenseCategories ?? []).map((category) => category.amount));
  const ticks = axisTicks(Math.max(0, ...points.map((point) => Math.max(point.revenue, point.expenses)))).map((value) => ({ value, label: compactMoney(value, currency, rate) }));
  const range = `1–${daysIn(month)} ${monthShort(month)} ${monthYear(month)}`;
  const activeBranches = reports.viewer.branches.filter((b) => b.is_active);
  const branchRows = activeBranches
    .map((b) => branchRow(b, month))
    .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0));

  return (
    <>
      <Card id="daily-card" title={t.daily} sub={fill(t.dailySub, { range, scope: scopeText, currency })}>
        <div className="flex flex-col gap-0.5">
          <span className="text-sm text-muted-foreground">{fill(t.revenueIn, { month: monthText })}</span>
          <span className="font-numeric text-3xl font-semibold tabular-nums">{wholeAmountText(figures.revenue, currency, rate)}</span>
        </div>
        <div aria-hidden="true" className="flex gap-4 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full bg-chart-1" />{t.dailyRevenue}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full bg-chart-expense" />{t.dailyExpenses}</span>
        </div>
        <div className="sr-only">
          <table>
            <caption>{t.daily}</caption>
            <thead>
              <tr>
                <th scope="col">{t.day}</th>
                <th scope="col">{t.dailyRevenue}</th>
                <th scope="col">{t.dailyExpenses}</th>
              </tr>
            </thead>
            <tbody>
              {points.map((point) => (
                <tr key={point.day}>
                  <th scope="row">{`${point.day} ${monthShort(month)}`}</th>
                  <td>{money(point.revenue, false)}</td>
                  <td>{money(point.expenses, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <DailyChart points={points} ticks={ticks} names={{ revenue: t.dailyRevenue, expenses: t.dailyExpenses }} dayLabel={(day) => `${day} ${monthShort(month)}`} />
      </Card>

      <div className={cn("grid gap-6", all ? "md:grid-cols-2" : "")}>
        {all ? (
          <Card id="top3-card" title={t.top3} sub={fill(t.top3Sub, { month: `${monthText} ${monthYear(month)}`, currency })}>
            <ul className="flex flex-col gap-3 text-sm">
              {branchRows.slice(0, 3).map((branch) => (
                <li key={branch.id} data-branch={branch.id} className="flex items-center gap-3">
                  <span className="w-28 shrink-0 truncate">{branch.name}</span>
                  <Bar value={branch.revenue ?? 0} max={branchRows[0]?.revenue ?? 0} />
                  <span className="font-numeric whitespace-nowrap tabular-nums">{branch.revenue === null ? "—" : wholeAmountText(branch.revenue, currency, rate)}</span>
                </li>
              ))}

            </ul>
          </Card>
        ) : null}
        <Card id="categories-card" title={t.byCategory} sub={fill(t.byCategorySub, { month: `${monthText} ${monthYear(month)}`, scope: scopeText, currency })}>
          <ul className="flex flex-col gap-3 text-sm">
            {expenseCategories?.map((category) => (
              <li key={category.name} data-category={category.name} className="flex items-center gap-3">
                <span className="w-32 shrink-0 truncate">{category.name}</span>
                <Bar value={category.amount} max={maxCategory} />
                <span className="font-numeric whitespace-nowrap tabular-nums">{wholeAmountText(category.amount, currency, rate)}</span>
              </li>
            ))}
          </ul>
          {expenseCategories === null ? <p className="text-sm text-muted-foreground">The report API did not return expense categories for this period.</p> : null}
        </Card>
      </div>

      <Card id="top10-card" title={t.top10} sub={fill(t.top10Sub, { month: `${monthText} ${monthYear(month)}`, currency })}>
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.top10None}</p>
        ) : (
        <div className="-mx-5 overflow-x-auto">
          <Table className="[&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
            <TableHeader>
              <TableRow>
                <TableHead scope="col" className="w-10">{t.rank}</TableHead>
                <TableHead scope="col">{t.item}</TableHead>
                <TableHead scope="col" className="text-right">{t.sales}</TableHead>
                <TableHead scope="col">{t.share}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {top.map((entry) => (
                <TableRow key={entry.rank} data-row={`top-${entry.rank}`}>
                  <TableCell className="text-muted-foreground">{entry.rank}</TableCell>
                  <TableCell className="font-medium">{entry.item}</TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{money(entry.sales)}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <Bar value={entry.share} max={top[0]?.share ?? 0} />

                      <span className="w-12 text-right font-numeric tabular-nums">{entry.share.toFixed(1)}%</span>
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        )}
      </Card>

      {all ? <BranchPerformanceSection reports={reports} version={version} /> : null}
    </>
  );
}

export function BranchPerformanceSection({ reports, version, bare = false }: { reports: Reports; version: Version; bare?: boolean }) {
  const { rows } = useBusinessRows();
  const { month } = version;
  const activeBranches = reports.viewer.branches.filter((b) => b.is_active);
  const branchRows = activeBranches
    .map((b) => branchRow(b, month))
    .sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0));
  const openItem = (id: string) => id === OPEN_ITEM_BRANCH && hasOpenItem(month) && !version.variant;
  return <BranchPerformance reports={reports} version={version} openItem={openItem} branchRows={branchRows} managers={rows.managers} bare={bare} />;
}

function BranchPerformance({
  reports,
  version,
  openItem,
  branchRows,
  managers,
  bare = false,
}: {
  reports: Reports;
  version: Version;
  bare?: boolean;
  openItem: (id: string) => boolean;
  branchRows: BranchRow[];
  managers: Parameters<typeof branchManagerOf>[0];
}) {
  const { currency, money, ownerName } = reports;
  const { month } = version;
  const totals = monthFigures[ALL_SCOPE][month];
  const Wrapper = bare ? BareCard : Card;
  return (
    <Wrapper id="branch-performance" title={t.branchPerformance} sub={fill(t.branchPerformanceSub, { month: `${monthName(month)} ${monthYear(month)}`, currency })}>
      {/* A phone gets a card per branch: the six-column table would hide its figures behind a sideways scroll */}
      <div data-slot="branch-cards" className="-mx-5 md:hidden">
        <div className="flex justify-end px-5 pb-2">
          <Link href="/branches" className={cn(buttonVariants({ variant: "link" }), "h-10 px-0 text-sm")}>
            {t.openBranches}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </div>
        <ul className="divide-y border-y">
          {branchRows.map((branch) => {
            const manager = branchManagerOf(managers, branch.id);
            const open = openItem(branch.id);
            return (
              <li key={branch.id} data-card={branch.id} className="flex flex-col gap-3 px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-col">
                    <span className="font-medium wrap-anywhere">
                      {branch.name}
                      {branch.isMain ? ` ${t.main}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground wrap-anywhere">{manager ? manager.user.user_name : `${ownerName} · ${t.ownerManaged}`}</span>
                  </div>
                  <StatusBadge tone={open ? "warning" : "success"}>{open ? t.recordOpen : t.recordComplete}</StatusBadge>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  <BranchFigure label={t.revenue}>{money(branch.revenue, false)}</BranchFigure>
                  <BranchFigure label={t.expenses}>{money(branch.expenses, false)}</BranchFigure>
                  <BranchFigure label={t.net} className="text-success">{money(branch.net_profit, false)}</BranchFigure>
                  <BranchFigure label={t.margin}>{branch.revenue !== null && branch.net_profit !== null ? `${margin({ revenue: branch.revenue, net_profit: branch.net_profit }).toFixed(1)}%` : "—"}</BranchFigure>
                </dl>
              </li>
            );
          })}
          <li data-card="all-branches" className="flex flex-col gap-3 bg-muted/40 px-5 py-4">
            <span className="font-medium">{t.allBranches}</span>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <BranchFigure label={t.revenue}>{money(totals.revenue, false)}</BranchFigure>
              <BranchFigure label={t.expenses}>{money(totals.expenses, false)}</BranchFigure>
              <BranchFigure label={t.net} className="text-success">{money(totals.net_profit, false)}</BranchFigure>
              <BranchFigure label={t.margin}>{`${margin(totals).toFixed(1)}%`}</BranchFigure>
            </dl>
          </li>
        </ul>
      </div>
      <div className="-mx-5 hidden overflow-x-auto md:block">
        <div className="flex justify-end px-5 pb-2">
          <Link href="/branches" className={cn(buttonVariants({ variant: "link" }), "h-10 px-0 text-sm")}>
            {t.openBranches}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </div>
        <Table className="min-w-[40rem] [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{t.branch}</TableHead>
              <TableHead scope="col" className="text-right">{t.revenue}</TableHead>
              <TableHead scope="col" className="text-right">{t.expenses}</TableHead>
              <TableHead scope="col" className="text-right">{t.net}</TableHead>
              <TableHead scope="col" className="text-right">{t.margin}</TableHead>
              <TableHead scope="col">{t.records}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {branchRows.map((branch) => {
              const manager = branchManagerOf(managers, branch.id);
              const open = openItem(branch.id);
              return (
                <TableRow key={branch.id} data-row={branch.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">
                        {branch.name}
                        {branch.isMain ? ` ${t.main}` : ""}
                      </span>
                      <span className="text-xs text-muted-foreground">{manager ? manager.user.user_name : `${ownerName} · ${t.ownerManaged}`}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{money(branch.revenue, false)}</TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{money(branch.expenses, false)}</TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap text-success tabular-nums">{money(branch.net_profit, false)}</TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">{branch.revenue !== null && branch.net_profit !== null ? `${margin({ revenue: branch.revenue, net_profit: branch.net_profit }).toFixed(1)}%` : "—"}</TableCell>
                  <TableCell>
                    <StatusBadge tone={open ? "warning" : "success"}>{open ? t.recordOpen : t.recordComplete}</StatusBadge>
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow data-row="all-branches" className="bg-muted/40 font-medium">
              <TableCell>{t.allBranches}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{money(totals.revenue, false)}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{money(totals.expenses, false)}</TableCell>
              <TableCell className="text-right font-numeric whitespace-nowrap text-success tabular-nums">{money(totals.net_profit, false)}</TableCell>
              <TableCell className="text-right font-numeric tabular-nums">{margin(totals).toFixed(1)}%</TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </Wrapper>
  );
}

function BranchFigure({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("font-numeric whitespace-nowrap tabular-nums", className)}>{children}</dd>
    </div>
  );
}

/** The same content with no card of its own, for Profit & loss's By branch view, which sits in the tab's card */
function BareCard({ id, title, sub, children }: { id: string; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div data-slot={id} aria-label={title} className="flex min-w-0 flex-col gap-4">
      <div className="sr-only">
        <h2>{title}</h2>
        {sub ? <p>{sub}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function InsightsCard({ reports, version, text, onTab, onReview }: { reports: Reports; version: Version; text: ReportText; onTab: (tab: ReportTab) => void; onReview: () => void }) {
  const shown = [text.insights[0], text.insights[2] ?? text.insights[1]].filter((item): item is Insight => Boolean(item));
  return (

    <section data-slot="insights-card" aria-label={t.aiInsights} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t.aiInsights}</h2>
        <button type="button" className={cn(buttonVariants({ variant: "link" }), "h-10 px-0 text-sm")} onClick={() => onTab("insights")}>
          {fill(t.allInsights, { count: text.insights.length })}
          <ArrowRightIcon aria-hidden="true" />
        </button>
      </div>
      {shown.map((insight) => (
        <InsightCard key={insight.id} insight={insight} reports={reports} month={version.month} compact onReview={onReview} />
      ))}
    </section>
  );
}

