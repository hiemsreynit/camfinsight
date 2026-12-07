"use client";

import Link from "next/link";
import { BanknoteIcon, ClipboardCheckIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { ChangeLine } from "@/components/shared/change-indicator";
import { KpiCard, KpiRowSkeleton } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { THIS_MONTH, balanceUsd, displayedStatus } from "@/lib/finance-figures";
import { formatDay, formatDayMonth, formatMonth, formatTime } from "@/lib/format";
import { convert, formatMoney, toUsd } from "@/lib/money";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { cn } from "@/lib/utils";
import { billName } from "./bill-row";
import { dotOf } from "./categories-screen";
import { answers, fill, labels, overview, overviewEmpty, statusLabels } from "./content";
import { toneOf } from "./rules";
import { getOverview, type OverviewData, type OverviewPart } from "./financial-service";
import { SignedMoney } from "./line-table";
import { useViewer } from "./use-viewer";

function usePart<P extends OverviewPart>(part: P) {
  const viewer = useViewer(null);
  const { rows } = useFinanceRows();
  const load = useScreenLoad({ ms: 0, failed: false });
  const answer = getOverview(rows, { user: viewer.user! }, part);
  const retry = () => {
    load.retry();
  };
  return { load, data: answer.data as OverviewData[P] | null, rows, viewer, retry };
}

function Part({ part, skeleton, children }: { part: ReturnType<typeof usePart>; skeleton: React.ReactNode; children: React.ReactNode }) {
  return (
    <ScreenLoad state={part.load.state} skeleton={skeleton} errorText={overview.partFailed} errorHint={answers.loadFailedText} retryLabel={labels.tryAgain} onRetry={part.retry}>
      {children}
    </ScreenLoad>
  );
}

const CardSkeleton = () => (
  <KpiRowSkeleton />
);
const PanelSkeleton = () => <Skeleton aria-hidden="true" className="h-56 rounded-xl" />;

function Panel({ slot, title, sub, action, count, children }: { slot: string; title: string; sub?: string; action?: React.ReactNode; count?: number; children: React.ReactNode }) {
  return (
    <section data-slot={slot} className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {title}
            {count !== undefined ? <span className="rounded-full bg-accent px-2 py-0.5 font-numeric text-xs text-accent-foreground">{count}</span> : null}
          </h2>
          {sub ? <p className="text-sm text-muted-foreground">{sub}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function OverviewCards() {
  const part = usePart("cards");
  const { rows: sharedRows } = useBusinessRows();
  const rate = sharedRows.business.exchange_rate;
  const cards = part.data;
  const month = cards ? formatMonth(`${cards.month}-01`).split(" ")[0] : "";
  const line = (change: number | null, tone: "good" | "bad") => (change === null ? <span>{labels.dash}</span> : <ChangeLine change={change} tone={tone} text={fill(overview.vsLast, { change: `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(1)}%` })} />);
  const khr = (usd: number) => <span>{fill(overview.approx, { amount: formatMoney(convert(usd, "USD", "KHR", rate), "KHR") })}</span>;
  return (
    <Part part={part} skeleton={<CardSkeleton />}>
      {cards ? (
        <div data-slot="overview-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label={fill(overviewEmpty.revenueTitle, { month })} value={<Money amount={cards.revenue.usd_equivalent} />} unit="USD" icon={<TrendingUpIcon />}>
            {khr(cards.revenue.usd_equivalent)}
            {line(cards.revenue.change_percent, "good")}
          </KpiCard>
          <KpiCard label={fill(overviewEmpty.expensesTitle, { month })} value={<Money amount={cards.expenses.usd_equivalent} />} unit="USD" icon={<TrendingDownIcon />}>
            {khr(cards.expenses.usd_equivalent)}
            {line(cards.expenses.change_percent, "bad")}
          </KpiCard>
          <KpiCard label={overviewEmpty.unpaidTitle} value={<Money amount={cards.unpaid.usd_equivalent} />} unit="USD" icon={<BanknoteIcon />}>
            <span>
              {cards.unpaid.overdue_usd_equivalent > 0
                ? fill(cards.unpaid.open_count === 1 ? overviewEmpty.unpaidLineOne : overviewEmpty.unpaidLine, { n: cards.unpaid.open_count, amount: formatMoney(cards.unpaid.overdue_usd_equivalent, "USD") })
                : fill(cards.unpaid.open_count === 1 ? overviewEmpty.unpaidClearOne : overviewEmpty.unpaidClear, { n: cards.unpaid.open_count })}
            </span>
          </KpiCard>
          <KpiCard label={overviewEmpty.awaitingTitle} value={cards.awaiting_sign_off.count} icon={<ClipboardCheckIcon />}>
            <span>{cards.awaiting_sign_off.count === 1 ? overviewEmpty.awaitingLineOne : fill(overviewEmpty.awaitingLine, { n: cards.awaiting_sign_off.count })}</span>
          </KpiCard>
        </div>
      ) : null}
    </Part>
  );
}

export function OverviewCategories() {
  const part = usePart("categories");
  const data = part.data;
  return (
    <Part part={part} skeleton={<PanelSkeleton />}>
      <Panel
        slot="overview-categories"
        title={overview.byCategory}
        sub={fill(overview.byCategorySub, { month: formatMonth(`${THIS_MONTH}-01`), total: formatMoney(data?.total_usd ?? 0, "USD") })}
        action={
          <Link href="/financial-records/categories" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {overview.manageCategories}
          </Link>
        }
      >
        {!data || data.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{overviewEmpty.expenses}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.items.map((item) => {
              const category = part.rows.categories.find((row) => row.category_id === item.category_id);
              return (
                <li key={item.category_id} data-category={item.category_id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="flex min-w-0 items-center gap-2 wrap-anywhere">
                      <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", dotOf(category?.color ?? "grey"))} />
                      {category?.category_name ?? labels.dash}
                    </span>
                    <span className="flex shrink-0 items-baseline gap-3">
                      <Money amount={item.usd_equivalent} className="font-medium" />
                      <span data-slot="share" className="w-14 text-right font-numeric tabular-nums text-muted-foreground">{item.share_percent.toFixed(1)}%</span>
                    </span>
                  </div>
                  <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", dotOf(category?.color ?? "grey"))} style={{ width: `${Math.min(100, item.share_percent)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </Part>
  );
}

export function OverviewSignOff() {
  const part = usePart("sign_off");
  const { rows: businessRows } = useBusinessRows();
  const items = part.data?.items ?? [];
  return (
    <Part part={part} skeleton={<PanelSkeleton />}>
      <Panel slot="overview-sign-off" title={overview.awaiting} count={items.length}>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{overviewEmpty.signOff}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {items.map((rec) => {
              const account = part.rows.accounts.find((row) => row.financial_account_id === rec.financial_account_id);
              return (
                <li key={rec.reconciliation_id} data-row={rec.reconciliation_id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex min-w-0 flex-col wrap-anywhere">
                    <span className="text-sm font-medium">{fill(overview.awaitingRow, { account: account?.account_name ?? labels.dash })}</span>
                    <span className="text-xs text-muted-foreground">{fill(overview.awaitingSub, { period: formatMonth(rec.period_month), preparer: businessUserName(businessRows, rec.prepared_by), time: rec.submitted_at ? formatTime(rec.submitted_at) : labels.dash })}</span>
                  </span>
                  <Link href={`/financial-records/reconciliation/${rec.reconciliation_id}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
                    {overview.review}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </Part>
  );
}

export function OverviewBillsDue() {
  const part = usePart("bills_due");
  const items = part.data?.items ?? [];
  const branch = (id: string) => part.viewer.branches.find((row) => row.branch_id === id)?.branch_name ?? labels.dash;
  return (
    <Part part={part} skeleton={<PanelSkeleton />}>
      <Panel
        slot="overview-bills-due"
        title={overview.billsDue}
        sub={overview.billsDueSub}
        action={
          <Link href="/financial-records/bills" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
            {overview.viewBills}
          </Link>
        }
      >
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{overviewEmpty.billsDue}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {items.map((bill) => {
              const status = displayedStatus(bill);
              return (
                <li key={bill.bill_id} data-row={bill.bill_id} data-status={status} className="grid gap-1 py-3 text-sm first:pt-0 last:pb-0 sm:grid-cols-[1fr_6.5rem_6.5rem_7rem_7.5rem] sm:items-center sm:gap-3">
                  <Link href={`/financial-records/bills/${bill.bill_id}`} className="flex min-w-0 flex-col wrap-anywhere">
                    <span className="font-medium">{bill.supplier_name}</span>
                    <span className="text-xs text-muted-foreground">{`${billName(bill)} · ${branch(bill.branch_id)}`}</span>
                  </Link>
                  <span className="text-muted-foreground">{bill.bill_date ? formatDay(bill.bill_date) : labels.dash}</span>
                  <span>{bill.due_date ? formatDay(bill.due_date) : labels.dash}</span>
                  <Money amount={balanceUsd(bill)} symbol={false} className={cn("sm:text-right", status === "OVERDUE" && "text-destructive")} />
                  <StatusBadge tone={toneOf(status)} className="w-fit">{statusLabels[status]}</StatusBadge>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </Part>
  );
}

export function OverviewTransactions({ onViewAll, onOpen }: { onViewAll?: () => void; onOpen?: (id: string) => void }) {
  const part = usePart("transactions");
  const items = part.data?.items ?? [];
  return (
    <Part part={part} skeleton={<PanelSkeleton />}>
      <Panel
        slot="overview-transactions"
        title={overview.recent}
        sub={overview.recentSub}
        action={
          onViewAll ? (
            <button type="button" className="text-sm font-medium text-primary underline-offset-4 hover:underline" onClick={onViewAll}>
              {overview.viewAll}
            </button>
          ) : null
        }
      >
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{overviewEmpty.transactions}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {items.map((t) => (
              <li key={t.transaction_id} data-row={t.transaction_id}>
                <TransactionLine t={t} categories={part.rows.categories} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </Part>
  );
}

/** One transaction as the Overview and the month's panel list it: description, "31 Oct · Sales", the signed amount and, for KHR, ≈ USD beneath */
export function TransactionLine({ t, categories, onOpen }: { t: OverviewData["transactions"]["items"][number]; categories: { category_id: string; category_name: string }[]; onOpen?: (id: string) => void }) {
  const { rows: sharedRows } = useBusinessRows();
  const rate = sharedRows.business.exchange_rate;
  const category = categories.find((row) => row.category_id === t.category_id)?.category_name ?? labels.dash;
  const amount = t.transaction_type === "EXPENSE" ? -t.original_amount : t.original_amount;
  const body = (
    <>
      <span className="flex min-w-0 flex-col wrap-anywhere">
        <span className="text-sm font-medium">{t.description ?? t.reference_number ?? labels.dash}</span>
        <span className="text-xs text-muted-foreground">{`${formatDayMonth(`${t.transaction_date}T12:00:00+07:00`)} · ${category}`}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end">
        {t.transaction_type === "TRANSFER" ? <Money amount={t.original_amount} currency={t.original_currency} /> : <SignedMoney amount={amount} currency={t.original_currency} className="text-sm" />}
        {t.original_currency === "KHR" ? <span className="font-numeric text-xs tabular-nums text-muted-foreground">{`KHR · ${fill(overview.approx, { amount: formatMoney(toUsd(t.original_amount, "KHR", rate), "USD") })}`}</span> : null}
      </span>
    </>
  );
  return onOpen ? (
    <button type="button" className="flex w-full items-start justify-between gap-3 py-3 text-left first:pt-0 last:pb-0" onClick={() => onOpen(t.transaction_id)}>
      {body}
    </button>
  ) : (
    <div className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">{body}</div>
  );
}

