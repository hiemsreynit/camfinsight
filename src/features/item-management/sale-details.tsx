"use client";

import Link from "next/link";
import { RotateCcwIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { ForbiddenScreen } from "@/components/layout/forbidden-screen";
import { Money } from "@/components/shared/money";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { findUser } from "@/lib/business-rows";
import { useFocusOnArrival } from "@/lib/use-focus";
import { answers, badges, fill, labels, notFound, saleDetails, salesPage } from "./content";
import { useItemLoad, useItemRows, useSaleLines } from "./item-rows-provider";
import { DetailSkeleton } from "./list-skeleton";
import { ReverseSaleDialog } from "./reverse-sale-dialog";
import { methodText, sourceLabel } from "./sale-labels";
import { useReverseSale } from "./use-reverse-sale";
import { useViewer } from "./use-viewer";

export function SaleDetails({ sale_id }: { sale_id: string }) {
  const viewer = useViewer(null);
  if (!viewer.ready) {
    return (
      <div aria-busy="true" className="flex flex-col gap-6">
        <Skeleton className="h-10 w-72 max-w-full" />
        <DetailSkeleton />
      </div>
    );
  }
  return <SaleScreen sale_id={sale_id} />;
}

function SaleScreen({ sale_id }: { sale_id: string }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { rows } = useItemRows();
  const { rows: people } = useBusinessRows();
  const { rows: finance } = useFinanceRows();
  const load = useItemLoad(true);
  useSaleLines(sale_id);
  const reverse = useReverseSale();

  const found = rows.sales.find((row) => row.sale.sale_id === sale_id);
  // A sale only exists once the sales are read: until then, the skeleton, not "not found"
  if (!found && load.state !== "ready") {
    return <ScreenLoad state={load.state} skeleton={<DetailSkeleton />} errorText={answers.loadFailed} retryLabel={answers.tryAgain} onRetry={load.retry}>{null}</ScreenLoad>;
  }
  if (!found) return <NotFoundScreen title={notFound.title} href="/items/sales" linkLabel={notFound.backToSales} />;
  if (viewer.scope.locked && found.sale.branch_id !== viewer.scope.branch_id) return <ForbiddenScreen />;

  const { sale, lines } = found;
  const name = sale.sale_reference ? fill(saleDetails.heading, { sale_reference: sale.sale_reference }) : saleDetails.headingNoReference;
  const user = (id?: string | null) => (id ? (findUser(people, id)?.user_name ?? NO_FIGURE) : null);
  const recordedBy = user(sale.recorded_by_user_id);
  const branch = people.branches.find((b) => b.branch_id === sale.branch_id);
  const account = finance.accounts.find((a) => a.financial_account_id === sale.financial_account_id);
  const row = (label: string, value: React.ReactNode) => (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
    </>
  );

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items" className="inline-flex h-10 items-center" />}>{saleDetails.breadcrumbItems}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items/sales" className="inline-flex h-10 items-center" />}>{saleDetails.breadcrumbSales}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="max-w-64 truncate" title={name}>
                {name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-3">
              <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
                {name}
              </h1>
              {sale.status === "REVERSED" ? <StatusBadge tone="danger">{badges.reversed}</StatusBadge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {recordedBy ? fill(saleDetails.recorded, { date: formatDateTime(sale.sale_date), user_name: recordedBy }) : fill(saleDetails.recordedSystem, { date: formatDateTime(sale.sale_date) })}
            </p>
          </div>
          {sale.status === "COMPLETED" ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="h-10 px-4" onClick={(event) => reverse.request(sale.sale_id, event.currentTarget)}>
                <RotateCcwIcon aria-hidden="true" />
                {salesPage.reverseSale}
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <ScreenLoad
        state={load.state}
        skeleton={<DetailSkeleton />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          
          load.retry();
        }}
      >
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section data-slot="lines-card" className="min-w-0 rounded-xl border bg-card">
            <h2 className="p-5 pb-3 text-base font-semibold">{saleDetails.linesCard}</h2>
            <div className="hidden md:block">
              <div className="grid grid-cols-[minmax(0,1fr)_5rem_7rem_7rem_7rem] gap-3 border-y bg-muted/40 px-5 py-2 text-xs font-medium text-muted-foreground">
                <span>{saleDetails.columnItem}</span>
                <span className="text-right">{saleDetails.columnQuantity}</span>
                <span className="text-right">{saleDetails.columnPrice}</span>
                <span className="text-right">{saleDetails.columnAmount}</span>
                <span className="text-right">{saleDetails.columnUnitCost}</span>
              </div>
              <ul className="divide-y">
                {lines.map((line) => {
                  const item = rows.items.find((i) => i.item_id === line.item_id);
                  return (
                    <li key={line.sale_item_id} data-line={line.item_id} className="grid grid-cols-[minmax(0,1fr)_5rem_7rem_7rem_7rem] items-center gap-3 px-5 py-3 text-sm">
                      <Link href={`/items/${line.item_id}`} title={item?.item_name} className="-my-2.5 flex min-h-10 min-w-0 items-center truncate rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                        {item?.item_name}
                      </Link>
                      <span className="text-right font-numeric tabular-nums">{formatQuantity(line.quantity_sold)}</span>
                      <span className="min-w-0 truncate text-right"><Money amount={line.unit_price} currency={sale.currency} /></span>
                      <span className="min-w-0 truncate text-right"><Money amount={line.line_total} currency={sale.currency} /></span>
                      <span className="text-right"><Money amount={line.unit_cost} /></span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <ul className="divide-y border-t md:hidden">
              {lines.map((line) => {
                const item = rows.items.find((i) => i.item_id === line.item_id);
                return (
                  <li key={line.sale_item_id} data-line={line.item_id} className="flex flex-col gap-1 p-4 text-sm wrap-anywhere">
                    <Link href={`/items/${line.item_id}`} className="-my-2.5 flex min-h-10 items-center font-medium hover:underline">
                      {item?.item_name}
                    </Link>
                    <span className="text-muted-foreground">
                      {formatQuantity(line.quantity_sold)} × <Money amount={line.unit_price} currency={sale.currency} /> = <Money amount={line.line_total} currency={sale.currency} />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {saleDetails.columnUnitCost} · <Money amount={line.unit_cost} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="flex min-w-0 flex-col gap-6">
            <section data-slot="payment-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <h2 className="text-base font-semibold">{saleDetails.paymentCard}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                {row(saleDetails.source, sourceLabel[sale.source])}
                {row(saleDetails.branch, branch?.branch_name ?? NO_FIGURE)}
                {row(saleDetails.method, methodText[sale.payment_method])}
                {row(saleDetails.paidInto, account?.account_name ?? NO_FIGURE)}
                {row(saleDetails.subtotal, <Money amount={sale.subtotal} currency={sale.currency} />)}
                {row(saleDetails.discount, <Money amount={sale.discount_amount} currency={sale.currency} />)}
                {row(saleDetails.tax, <Money amount={sale.tax_amount} currency={sale.currency} />)}
                {row(saleDetails.total, <Money amount={sale.total_amount} currency={sale.currency} className="font-semibold" />)}
                {row(saleDetails.usdEquivalent, <Money amount={found.usd_equivalent} />)}
                {row(saleDetails.transaction, <span data-slot="transaction">{sale.transaction_id}</span>)}
              </dl>
            </section>

            {sale.status === "REVERSED" ? (
              <section data-slot="reversed-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
                <h2 className="text-base font-semibold">{saleDetails.reversedCard}</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                  {row(saleDetails.reversedAt, sale.reversed_at ? formatDateTime(sale.reversed_at) : NO_FIGURE)}
                  {row(saleDetails.reversedBy, user(sale.reversed_by_user_id) ?? NO_FIGURE)}
                  {row(saleDetails.reversedReason, sale.reverse_reason ?? NO_FIGURE)}
                </dl>
              </section>
            ) : null}
          </div>
        </div>
      </ScreenLoad>
      <ReverseSaleDialog controller={reverse} />
    </div>
  );
}
