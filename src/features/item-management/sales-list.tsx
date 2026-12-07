"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { InfoIcon, PlusIcon, ReceiptIcon, SearchXIcon, XIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getItemSalesSummaryAction, listItemSalesAction } from "@/features/sales-management/actions";
import { formatDate, formatDateTime, formatQuantity } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/page-size";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { BranchFilter } from "@/components/shared/branch-filter";
import type { ItemSaleRow, ItemSalesSummary } from "@/lib/api/sales";
import { answers, branchFilterLabels, emptyStates, fill, labels, noFilterMatch, noMatch, salesPage } from "./content";
import { ListSkeleton } from "./list-skeleton";
import { SALE_SOURCES, saleView } from "./queries";
import { SaleCardsRow } from "./sale-cards";
import { sourceLabel } from "./sale-labels";
import { SearchBox } from "@/components/shared/search-box";
import { useViewer } from "./use-viewer";
import { useRowLink } from "@/lib/use-row-link";

/** Where a line was sold: the sale sources, and an invoice (its lines count once it is sent) */
const ITEM_SALE_SOURCES = [...SALE_SOURCES, "INVOICE"] as const;
const sourceName = (source: string) => (source === "INVOICE" ? salesPage.invoice : (sourceLabel[source as keyof typeof sourceLabel] ?? source));

type Loaded = { rows: ItemSaleRow[]; total: number; page: number; page_size: number; summary: ItemSalesSummary | null };

/** The item lines of sales and invoices for the view, and the month's figures, read from sales-service */
function useItemSales(params: { q: string; branch: string | null; source: string | null; date: string | null; page: number }, ready: boolean) {
  const [data, setData] = useState<Loaded | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  const [attempt, setAttempt] = useState(0);
  const { q, branch, source, date, page } = params;
  useEffect(() => {
    if (!ready) return;
    let active = true;
    void Promise.all([
      listItemSalesAction({ search: q || undefined, branchId: branch, source, from: date ?? undefined, to: date ?? undefined, page: page - 1, size: PAGE_SIZE, sort: ["date,desc"] }),
      getItemSalesSummaryAction({ branchId: branch }),
    ]).then(
      ([list, summary]) => {
        if (!active) return;
        if (!list.ok) {
          setState("error");
          return;
        }
        setData({ rows: list.data.items, total: list.data.total_elements, page, page_size: PAGE_SIZE, summary: summary.ok ? summary.data : null });
        setState("ready");
      },
      () => active && setState("error"),
    );
    return () => {
      active = false;
    };
  }, [q, branch, source, date, page, ready, attempt]);
  const retry = useCallback(() => {
    setState("loading");
    setAttempt((n) => n + 1);
  }, []);
  return { data, state, retry };
}

export function SalesList() {
  const rowLink = useRowLink();
  const root = useFocusOnArrival();
  const view = useView();
  const current = saleView(view.params);
  const source = ITEM_SALE_SOURCES.find((candidate) => candidate === view.params.get("source")) ?? null;
  const viewer = useViewer(current.branch);
  const scopeBranch = viewer.scope.branch_id;
  const { data, state, retry } = useItemSales(
    { q: current.q.trim(), branch: scopeBranch, source, date: current.date, page: Math.max(1, Number(current.page) || 1) },
    viewer.ready,
  );

  const searching = current.q.trim() !== "";
  const showBranch = scopeBranch === null;
  const summary = data?.summary ?? null;
  const figures = {
    units: summary?.units_sold ?? 0,
    revenue: summary?.item_revenue ?? 0,
    top_item_id: summary?.top_item?.item_id ?? null,
    online: summary?.online_sales ?? 0,
  };
  const unfiltered = !searching && source === null && current.date === null;
  const noData = data !== null && data.total === 0 && unfiltered;

  const sourceOptions = [{ value: "", label: salesPage.sourceAll }, ...ITEM_SALE_SOURCES.map((value) => ({ value, label: sourceName(value) }))];
  const sourceText = sourceOptions.find((option) => option.value === (source ?? ""))?.label ?? salesPage.sourceAll;
  const linkOf = (row: ItemSaleRow) => (row.source === "INVOICE" ? `/sales/invoices/${row.document_id}` : `/items/sales/${row.document_id}`);
  const when = (row: ItemSaleRow) => (row.source === "INVOICE" ? formatDate(row.date) : formatDateTime(row.date));
  const page = data ?? { rows: [], total: 0, page: 1, page_size: PAGE_SIZE, summary: null };

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
          {salesPage.title}
        </h1>
        <Link href="/items/sales/new" className={cn(buttonVariants(), "h-10 px-4")}>
          <PlusIcon aria-hidden="true" />
          {salesPage.recordSale}
        </Link>
      </div>

      <ScreenLoad
        state={viewer.ready ? (data === null && state === "ready" ? "loading" : state) : "loading"}
        skeleton={<ListSkeleton cards={4} />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={retry}
      >
        <SaleCardsRow figures={figures} topItemName={summary?.top_item?.item_name ?? null} />
        <section className="rounded-xl border bg-card">
          {noData ? (
            <EmptyState icon={<ReceiptIcon />} title={emptyStates.noSales} />
          ) : (
            <>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={salesPage.search} q={current.q} onSearch={view.setSearch} />
                {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} labels={branchFilterLabels} />}
                <FilterMenu
                  triggerLabel={fill(salesPage.source, { source: sourceText })}
                  value={source ?? ""}
                  options={sourceOptions}
                  onChange={(next) => view.set({ source: next === "" ? null : next })}
                />
                {current.date ? (
                  <span data-slot="date-chip" className="inline-flex h-10 items-center gap-1 rounded-lg border border-primary/30 bg-accent pr-1 pl-3 text-sm font-medium text-accent-foreground">
                    {fill(salesPage.dateChip, { date: formatDate(`${current.date}T12:00:00+07:00`) })}
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={labels.clearDate} onClick={() => view.set({ date: null })}>
                      <XIcon aria-hidden="true" />
                    </Button>
                  </span>
                ) : null}
              </div>
              {page.total === 0 ? (
                <EmptyState
                  icon={<SearchXIcon />}
                  title={searching ? fill(noMatch.sales.title, { search: current.q.trim() }) : noFilterMatch.sales.title}
                  text={searching ? noMatch.sales.text : undefined}
                >
                  <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set(searching ? { q: null } : { branch: null, source: null, date: null })}>
                    {searching ? noMatch.sales.clear : noFilterMatch.sales.clear}
                  </Button>
                </EmptyState>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table className="min-w-[60rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">{salesPage.columnDate}</TableHead>
                          <TableHead scope="col">{salesPage.columnItem}</TableHead>
                          <TableHead scope="col">{salesPage.columnReference}</TableHead>
                          <TableHead scope="col" className="text-right">
                            {salesPage.columnQuantity}
                          </TableHead>
                          <TableHead scope="col" className="text-right">
                            {salesPage.columnUnitPrice}
                          </TableHead>
                          <TableHead scope="col" className="text-right">
                            {salesPage.columnTotal}
                          </TableHead>
                          {showBranch ? <TableHead scope="col">{salesPage.columnBranch}</TableHead> : null}
                          <TableHead scope="col">{salesPage.columnSource}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {page.rows.map((row, index) => (
                          <TableRow key={`${row.document_id}-${row.item_id}-${index}`} data-row={row.document_id} {...rowLink(linkOf(row))}>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{when(row)}</TableCell>
                            <TableCell className="max-w-64 truncate font-medium" title={row.item_name}>
                              {row.item_name}
                            </TableCell>
                            <TableCell className="max-w-48 truncate">
                              <Link href={linkOf(row)} title={row.reference} className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                                {row.reference || salesPage.noReference}
                              </Link>
                            </TableCell>
                            <TableCell className="text-right font-numeric tabular-nums">{formatQuantity(row.quantity)}</TableCell>
                            <TableCell className="text-right">
                              <Money amount={row.unit_price} currency={row.currency} />
                            </TableCell>
                            <TableCell className="text-right">
                              <Money amount={row.total} currency={row.currency} />
                            </TableCell>
                            {showBranch ? <TableCell>{row.branch_name}</TableCell> : null}
                            <TableCell>{sourceName(row.source)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y md:hidden">
                    {page.rows.map((row, index) => (
                      <li key={`${row.document_id}-${row.item_id}-${index}`} data-row={row.document_id} className="flex flex-col gap-1.5 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <span className="min-w-0 truncate text-sm font-medium">{row.item_name}</span>
                          <span className="shrink-0 text-sm">
                            <Money amount={row.total} currency={row.currency} />
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                          <Link href={linkOf(row)} className="min-w-0 truncate hover:underline">
                            {row.reference || salesPage.noReference}
                          </Link>
                          <span className="shrink-0">{formatQuantity(row.quantity)} × <Money amount={row.unit_price} currency={row.currency} /></span>
                        </div>
                        <span className="truncate text-xs text-muted-foreground">
                          {[when(row), showBranch ? row.branch_name : null, sourceName(row.source)].filter(Boolean).join(" · ")}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <ListFooter
                    page={page}
                    showing={salesPage.showing}
                    labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                    onPageChange={view.setPage}
                  />
                </>
              )}
            </>
          )}
        </section>

        <div className="flex gap-3 rounded-xl border border-primary/30 bg-card p-4">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">{salesPage.noteTitle}</p>
            <p className="text-sm text-muted-foreground">{salesPage.noteText}</p>
          </div>
        </div>
      </ScreenLoad>
    </div>
  );
}

/** What the page shows before its client screen has loaded: the heading and a skeleton */
export function SalesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {salesPage.title}
      </h1>
      <ListSkeleton cards={4} />
    </div>
  );
}
