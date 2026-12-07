"use client";

import Link from "next/link";
import { FileTextIcon, MicIcon, PlusIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SearchBox } from "@/components/shared/search-box";
import { formatDate } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { BranchFilter } from "./branch-filter";
import { invoicesPage, labels, messages, recordNames, tryAgain } from "./content";
import type { ComboOption } from "./option-combobox";
import { SearchFilterMenu } from "@/components/shared/search-filter-menu";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { invoiceSummary } from "./figures";
import { InvoiceCardsRow } from "./invoice-cards";
import { ListSkeleton } from "./list-skeleton";
import { NoResults } from "./no-results";
import { INVOICE_TABS, hasInvoices, invoiceCustomers, invoiceView, queryInvoices, customerDisplayName, type InvoiceListRow, type InvoiceTab } from "./queries";
import { useSalesRows } from "./sales-rows-provider";
import { SortHeader } from "./sort-header";
import { statusLabel, statusTone } from "./status-labels";
import { useViewer } from "./use-viewer";
import { useEffect } from "react";
import { listCustomersAction } from "./actions";
import { useRowLink } from "@/lib/use-row-link";

const tabLabel: Record<InvoiceTab, string> = {
  all: invoicesPage.tabAll,
  draft: invoicesPage.tabDraft,
  sent: invoicesPage.tabSent,
  partially_paid: invoicesPage.tabPartiallyPaid,
  overdue: invoicesPage.tabOverdue,
  paid: invoicesPage.tabPaid,
  overpaid: invoicesPage.tabOverpaid,
  cancelled: invoicesPage.tabCancelled,
};

const dayOf = (date: string) => formatDate(`${date}T12:00:00+07:00`);

export function InvoicesScreen() {
  const rowLink = useRowLink();
  const root = useFocusOnArrival();
  const view = useView();
  const current = invoiceView(view.params);
  const viewer = useViewer(current.branch);
  const { rows: stored, update, load: salesLoad, reload } = useSalesRows();
  const rows = stored;
  const load = useScreenLoad({ ms: 0, failed: false });

  useEffect(() => {
    let active = true;
    void listCustomersAction().then((res) => {
      if (!active) return;
      if (res.ok) {
        update((prev) => {
          const existingIds = new Set(res.data.map((c) => c.customer_id));
          return {
            ...prev,
            customers: [
              ...res.data,
              ...prev.customers.filter((c) => !existingIds.has(c.customer_id)),
            ],
          };
        });
      } else {
        notify({ title: "Customers could not be loaded", text: res.message, tone: "error" });
      }
    }).catch(() => notify({ title: "Customers could not be loaded", text: messages.loadFailed, tone: "error" }));
    return () => {
      active = false;
    };
  }, [update]);

  const scopeBranch = viewer.scope.branch_id;
  const summary = invoiceSummary(rows, scopeBranch, viewer.rate);
  const { page, counts } = queryInvoices(rows, current, viewer.branches, scopeBranch, viewer.rate);
  // No data yet is the business's (or the manager's branch's), not what the owner's Branch filter leaves
  const noData = !hasInvoices(rows, viewer.scope.locked ? scopeBranch : null);
  const showBranch = scopeBranch === null;
  const customerOptions: ComboOption[] = invoiceCustomers(rows, scopeBranch).map((customer) => ({ value: customer.customer_id, label: customerDisplayName(customer) }));

  const sorting = { sort: current.sort, order: current.order };
  const sortBy = (sort: typeof current.sort) => (order: "asc" | "desc") => view.set({ sort: sort === "invoice_date" && order === "desc" ? null : sort, order: sort === "invoice_date" && order === "desc" ? null : order });

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {invoicesPage.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{invoicesPage.subtitle}</p>
        </div>
        <CreateInvoiceLink />
      </div>

      <ScreenLoad
        state={!viewer.ready ? "loading" : salesLoad !== "ready" ? salesLoad : load.state}
        skeleton={<ListSkeleton cards={4} />}
        errorText={messages.loadFailed}
        retryLabel={tryAgain}
        onRetry={() => {
          if (salesLoad === "error") void reload();
          else load.retry();
        }}
      >
        <InvoiceCardsRow summary={summary} />
        <section className="rounded-xl border bg-card">
          {noData ? (
            <EmptyState icon={<FileTextIcon />} title={messages.noInvoices}>
              <CreateInvoiceLink />
            </EmptyState>
          ) : (
            <Tabs value={current.status} onValueChange={(next) => view.set({ status: next === "all" ? null : String(next) })}>
              <TabsList variant="line" aria-label={invoicesPage.tabs} className="h-12! w-full justify-start gap-2 overflow-x-auto border-b px-2">
                {INVOICE_TABS.map((value) => (
                  <TabsTrigger key={value} value={value} className="h-12! flex-none gap-2 px-3 data-active:text-primary">
                    {tabLabel[value]}
                    <span className="rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground" data-count={value}>
                      {counts[value]}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={current.status} className="flex flex-col">
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <SearchBox label={invoicesPage.search} q={current.q} onSearch={view.setSearch} />
                  <SearchFilterMenu
                    triggerLabel={`${invoicesPage.customer}: ${customerOptions.find((option) => option.value === current.customer)?.label ?? invoicesPage.allCustomers}`}
                    value={current.customer ?? ""}
                    options={[{ value: "", label: invoicesPage.allCustomers }, ...customerOptions]}
                    onChange={(customer) => view.set({ customer: customer === "" ? null : customer })}
                    searchLabel={invoicesPage.searchCustomers}
                    noMatch={invoicesPage.customerNoMatch}
                  />
                  <DateRangeFilter from={current.from} to={current.to} onApply={(range) => view.set(range)} labels={{ trigger: invoicesPage.dateRange, from: invoicesPage.issuedFrom, to: invoicesPage.issuedTo, apply: invoicesPage.apply, clear: invoicesPage.clear }} />
                  {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} />}
                </div>
                {page.total === 0 ? (
                  <NoResults records={recordNames.invoices} search={current.q} onClear={() => view.set({ q: null, status: null, customer: null, from: null, to: null, branch: null })} />
                ) : (
                  <>
                    <div className="hidden md:block">
                      <Table className="min-w-[60rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                        <TableHeader>
                          <TableRow>
                            <SortHeader label={invoicesPage.columnInvoice} active={sorting.sort === "invoice_number"} order={sorting.order} onSort={sortBy("invoice_number")} />
                            <TableHead scope="col">{invoicesPage.columnCustomer}</TableHead>
                            <SortHeader label={invoicesPage.columnIssued} active={sorting.sort === "invoice_date"} order={sorting.order} onSort={sortBy("invoice_date")} />
                            <SortHeader label={invoicesPage.columnDue} active={sorting.sort === "due_date"} order={sorting.order} onSort={sortBy("due_date")} />
                            <SortHeader label={invoicesPage.columnTotal} active={sorting.sort === "total_amount"} order={sorting.order} align="right" onSort={sortBy("total_amount")} />
                            <SortHeader label={invoicesPage.columnBalance} active={sorting.sort === "balance_due"} order={sorting.order} align="right" onSort={sortBy("balance_due")} />
                            <TableHead scope="col">{invoicesPage.columnStatus}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {page.rows.map((row) => (
                            <TableRow key={row.invoice.invoice_id} data-row={row.invoice.invoice_id} {...rowLink(`/sales/invoices/${row.invoice.invoice_id}`)}>
                              <TableCell className="max-w-48">
                                <InvoiceLink row={row} />
                              </TableCell>
                              <TableCell className="max-w-64">
                                <CustomerCell row={row} showBranch={showBranch} />
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{dayOf(row.invoice.invoice_date)}</TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{dayOf(row.invoice.due_date)}</TableCell>
                              <TableCell className="max-w-40 text-right">
                                <UsdCell row={row} kind="total" />
                              </TableCell>
                              <TableCell className="max-w-40 text-right">
                                <UsdCell row={row} kind="balance" />
                              </TableCell>
                              <TableCell>
                                <StatusBadge tone={statusTone[row.shown]}>{statusLabel[row.shown]}</StatusBadge>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <ul className="divide-y md:hidden">
                      {page.rows.map((row) => (
                        <li key={row.invoice.invoice_id} data-row={row.invoice.invoice_id} className="flex flex-col gap-2 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <InvoiceLink row={row} />
                              <CustomerCell row={row} showBranch={showBranch} />
                            </div>
                            <StatusBadge tone={statusTone[row.shown]}>{statusLabel[row.shown]}</StatusBadge>
                          </div>
                          <div className="flex items-end justify-between gap-3 text-xs text-muted-foreground">
                            <span>
                              {dayOf(row.invoice.invoice_date)} → {dayOf(row.invoice.due_date)}
                            </span>
                            <span className="flex min-w-0 flex-col items-end gap-0.5 text-sm text-foreground">
                              <UsdCell row={row} kind="total" />
                              <UsdCell row={row} kind="balance" />
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <ListFooter page={page} showing={invoicesPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
              </TabsContent>
            </Tabs>
          )}
        </section>
      </ScreenLoad>
    </div>
  );
}

function CreateInvoiceLink() {
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/sales/invoices/voice" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
        <MicIcon aria-hidden="true" />
        {invoicesPage.voice}
      </Link>
      <Link href="/sales/invoices/new" className={cn(buttonVariants(), "h-10 px-4")}>
        <PlusIcon aria-hidden="true" />
        {invoicesPage.create}
      </Link>
    </div>
  );
}

function InvoiceLink({ row }: { row: InvoiceListRow }) {
  return (
    <Link
      href={`/sales/invoices/${row.invoice.invoice_id}`}
      title={row.invoice.invoice_number}
      className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {row.invoice.invoice_number}
    </Link>
  );
}

function CustomerCell({ row, showBranch }: { row: InvoiceListRow; showBranch: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-sm" title={row.customer_name}>
        {row.customer_name}
      </span>
      {showBranch ? (
        <span className="truncate text-xs text-muted-foreground" data-slot="branch">
          {row.branch_name}
        </span>
      ) : null}
    </span>
  );
}

function UsdCell({ row, kind }: { row: InvoiceListRow; kind: "total" | "balance" }) {
  const { invoice } = row;
  if (kind === "balance" && row.shown === "DRAFT") return <span className="text-muted-foreground">{invoicesPage.noBalance}</span>;
  const usd = kind === "total" ? row.usd_total : row.usd_balance;
  const own = kind === "total" ? invoice.total_amount : row.shown === "CANCELLED" ? 0 : invoice.balance_due;
  const overdue = kind === "balance" && row.shown === "OVERDUE";
  return (
    <span className="flex min-w-0 flex-col items-end" data-cell={`${kind}-${invoice.invoice_id}`}>
      <Money amount={usd} className={cn("max-w-full truncate", overdue && "text-destructive")} />
      {invoice.currency === "KHR" ? <Money amount={own} currency="KHR" className="max-w-full truncate text-xs text-muted-foreground" /> : null}
    </span>
  );
}

/** What the page shows before its client screen has loaded: the heading and a skeleton */
export function InvoicesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {invoicesPage.title}
      </h1>
      <ListSkeleton cards={4} />
    </div>
  );
}
