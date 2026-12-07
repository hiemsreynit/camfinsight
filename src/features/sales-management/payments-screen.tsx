"use client";

import { CalendarClockIcon, CircleDollarSignIcon, ReceiptTextIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { ChangeIndicator } from "@/components/shared/change-indicator";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { KpiCard } from "@/components/shared/kpi-card";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { NO_FIGURE } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { BranchFilter } from "./branch-filter";
import { counts, fill, labels, messages, paymentsPage, recordNames, tryAgain } from "./content";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { paymentKpis } from "./figures";
import { ListSkeleton } from "./list-skeleton";
import { NoResults } from "./no-results";
import { methodNames } from "./payment-labels";
import { PaymentTable } from "./payment-rows";
import { PAYMENT_METHODS, hasPayments, paymentAccounts, paymentView, queryPayments } from "./queries";
import { TODAY, monthName } from "./rules";
import { useSalesRows } from "./sales-rows-provider";
import { useViewer } from "./use-viewer";

export function PaymentsScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = paymentView(view.params);
  const viewer = useViewer(current.branch);
  const { rows: stored, load: salesLoad, reload } = useSalesRows();
  const { rows: people } = useBusinessRows();
  const { rows: finance } = useFinanceRows();
  const rows = stored;
  const load = useScreenLoad({ ms: 0, failed: false });

  const scopeBranch = viewer.scope.branch_id;
  const kpis = paymentKpis(rows, scopeBranch, viewer.rate);
  const page = queryPayments(rows, current, people, viewer.branches, scopeBranch, viewer.rate, undefined, finance.accounts);
  // No data yet is the business's (or the manager's branch's), not what the owner's Branch filter leaves
  const noData = !hasPayments(rows, viewer.scope.locked ? scopeBranch : null);
  const accounts = paymentAccounts(rows, scopeBranch, finance.accounts);
  const methodOptions = [{ value: "", label: paymentsPage.methodAll }, ...PAYMENT_METHODS.map((value) => ({ value, label: methodNames[value] }))];
  const accountOptions = [{ value: "", label: paymentsPage.accountAll }, ...accounts.map((account) => ({ value: account.id, label: account.name }))];
  const labelOf = (options: { value: string; label: string }[], value: string | null) => options.find((option) => option.value === (value ?? ""))?.label ?? options[0].label;
  const month = monthName(TODAY);
  const change = kpis.count_change;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {paymentsPage.title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{paymentsPage.subtitle}</p>
      </div>

      <ScreenLoad
        state={!viewer.ready ? "loading" : salesLoad !== "ready" ? salesLoad : load.state}
        skeleton={<ListSkeleton cards={3} />}
        errorText={messages.loadFailed}
        retryLabel={tryAgain}
        onRetry={() => {
          if (salesLoad === "error") void reload();
          else load.retry();
        }}
      >
        <div data-slot="payment-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <KpiCard
            label={fill(paymentsPage.received, { month })}
            value={
              <span data-figure="received" className="min-w-0 truncate">
                <Money amount={kpis.received} />
              </span>
            }
            unit="USD"
            icon={<CircleDollarSignIcon />}
          >
            {kpis.received_change !== null ? (
              <>
                <ChangeIndicator change={kpis.received_change} />
                <span>{paymentsPage.vsLastMonth}</span>
              </>
            ) : null}
          </KpiCard>
          <KpiCard
            label={paymentsPage.recorded}
            value={<span data-figure="count">{kpis.count}</span>}
            icon={<ReceiptTextIcon />}
          >
            <span className="w-full" data-line="count">
              {fill(kpis.count === 1 ? counts.payments.one : counts.payments.other, { n: kpis.count })}
            </span>
            {change !== 0 ? (
              <span className="w-full" data-line="change">
                {fill(change > 0 ? paymentsPage.moreThan : paymentsPage.fewerThan, { n: Math.abs(change) })}
              </span>
            ) : null}
          </KpiCard>
          <KpiCard
            label={paymentsPage.averageDays}
            value={<span data-figure="average_days">{kpis.average_days ?? NO_FIGURE}</span>}
            unit={kpis.average_days === null ? undefined : paymentsPage.days}
            icon={<CalendarClockIcon />}
          >
            {kpis.paid_invoice_count === 0 ? null : (
              <span data-line="paid-count">{fill(kpis.paid_invoice_count === 1 ? counts.paidInvoices.one : counts.paidInvoices.other, { n: kpis.paid_invoice_count })}</span>
            )}
          </KpiCard>
        </div>

        <section className="rounded-xl border bg-card">
          {noData ? (
            <EmptyState icon={<ReceiptTextIcon />} title={messages.noPayments} />
          ) : (
            <>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={paymentsPage.search} q={current.q} onSearch={view.setSearch} />
                <DateRangeFilter from={current.from} to={current.to} onApply={(range) => view.set(range)} labels={{ trigger: paymentsPage.dateRange, from: paymentsPage.dateFrom, to: paymentsPage.dateTo, apply: paymentsPage.apply, clear: paymentsPage.clear }} />
                <FilterMenu
                  triggerLabel={fill(paymentsPage.method, { method: labelOf(methodOptions, current.method) })}
                  value={current.method ?? ""}
                  options={methodOptions}
                  onChange={(method) => view.set({ method: method === "" ? null : method })}
                />
                <FilterMenu
                  triggerLabel={fill(paymentsPage.account, { account: labelOf(accountOptions, current.account) })}
                  value={current.account ?? ""}
                  options={accountOptions}
                  onChange={(account) => view.set({ account: account === "" ? null : account })}
                />
                {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} />}
              </div>
              {page.total === 0 ? (
                <NoResults records={recordNames.payments} search={current.q} onClear={() => view.set({ q: null, from: null, to: null, method: null, account: null, branch: null })} />
              ) : (
                <PaymentTable rows={page.rows} showCustomer showBranch={scopeBranch === null} />
              )}
              <ListFooter page={page} showing={paymentsPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
            </>
          )}
        </section>
      </ScreenLoad>
    </div>
  );
}

/** What the page shows before its client screen has loaded: the heading and a skeleton */
export function PaymentsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {paymentsPage.title}
      </h1>
      <ListSkeleton cards={3} />
    </div>
  );
}
