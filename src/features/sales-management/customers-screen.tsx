"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { MoreHorizontalIcon, PlusIcon, UsersIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SearchBox } from "@/components/shared/search-box";
import { formatMoney, NO_FIGURE } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { counts, customersPage, fill, labels, messages, recordNames, tryAgain } from "./content";
import { CustomerConfirmDialogs } from "./customer-confirm-dialogs";
import { CustomerDialog } from "./customer-dialog";
import { ListSkeleton } from "./list-skeleton";
import { NoResults } from "./no-results";
import { hasCustomers, queryCustomers, customerDisplayName, customerView, type CustomerListRow } from "./queries";
import { useSalesRows } from "./sales-rows-provider";
import { SortHeader } from "./sort-header";
import { useCustomerActions, type CustomerActionsController } from "./use-customer-actions";
import { useCustomerDialog, type CustomerDialogController } from "./use-customer-dialog";
import { useViewer } from "./use-viewer";
import { listCustomersAction } from "./actions";
import { useRowLink } from "@/lib/use-row-link";

export function CustomersScreen() {
  const rowLink = useRowLink();
  const root = useFocusOnArrival();
  const view = useView();
  const current = customerView(view.params);
  const viewer = useViewer(null);
  const { rows: stored, update, load: salesLoad, reload } = useSalesRows();
  const dialog = useCustomerDialog();
  const actions = useCustomerActions();
  const rows = stored;
  const load = useScreenLoad({ ms: 0, failed: false });

  useEffect(() => {
    let active = true;
    void listCustomersAction().then((res) => {
      if (!active) return;
      if (res.ok) {
        update((prev) => {
          const existingIds = new Set(res.data.map((c) => c.customer_id));
          const merged = [
            ...res.data,
            ...prev.customers.filter((c) => !existingIds.has(c.customer_id)),
          ];
          return { ...prev, customers: merged };
        });
      } else {
        notify({ title: "Customers could not be loaded", text: res.message, tone: "error" });
      }
    }).catch(() => notify({ title: "Customers could not be loaded", text: messages.loadFailed, tone: "error" }));
    return () => {
      active = false;
    };
  }, [update]);

  const page = queryCustomers(rows, current, viewer.scope.branch_id, viewer.rate);
  const statusOptions = [
    { value: "active", label: customersPage.statusActive },
    { value: "inactive", label: customersPage.statusInactive },
    { value: "all", label: customersPage.statusAll },
  ];
  const balanceOptions = [
    { value: "any", label: customersPage.balanceAny },
    { value: "has", label: customersPage.balanceHas },
    { value: "overdue", label: customersPage.balanceOverdue },
  ];
  const labelOf = (options: { value: string; label: string }[], value: string) => options.find((option) => option.value === value)?.label ?? "";

  const sorting = { sort: current.sort, order: current.order };
  const sortBy = (sort: typeof current.sort) => (order: "asc" | "desc") => view.set({ sort: sort === "customer_name" && order === "asc" ? null : sort, order: sort === "customer_name" && order === "asc" ? null : order });

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {customersPage.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{customersPage.subtitle}</p>
        </div>
        <AddCustomerButton dialog={dialog} />
      </div>

      <ScreenLoad
        state={!viewer.ready ? "loading" : salesLoad !== "ready" ? salesLoad : load.state}
        skeleton={<ListSkeleton />}
        errorText={messages.loadFailed}
        retryLabel={tryAgain}
        onRetry={() => {
          if (salesLoad === "error") void reload();
          else load.retry();
        }}
      >
        <section className="rounded-xl border bg-card">
          {!hasCustomers(rows) ? (
            <EmptyState icon={<UsersIcon />} title={messages.noCustomers}>
              <AddCustomerButton dialog={dialog} />
            </EmptyState>
          ) : (
            <>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={customersPage.search} q={current.q} onSearch={view.setSearch} />
                <FilterMenu
                  triggerLabel={fill(customersPage.status, { status: labelOf(statusOptions, current.status) })}
                  value={current.status}
                  options={statusOptions}
                  onChange={(status) => view.set({ status: status === "active" ? null : status })}
                />
                <FilterMenu
                  triggerLabel={fill(customersPage.balance, { balance: labelOf(balanceOptions, current.balance) })}
                  value={current.balance}
                  options={balanceOptions}
                  onChange={(balance) => view.set({ balance: balance === "any" ? null : balance })}
                />
              </div>
              {page.total === 0 ? (
                <NoResults records={recordNames.customers} search={current.q} onClear={() => view.set({ q: null, status: null, balance: null })} />
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table className="min-w-[56rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                      <TableHeader>
                        <TableRow>
                          <SortHeader label={customersPage.columnCustomer} active={sorting.sort === "customer_name"} order={sorting.order} onSort={sortBy("customer_name")} />
                          <TableHead scope="col">{customersPage.columnPhone}</TableHead>
                          <TableHead scope="col">{customersPage.columnEmail}</TableHead>
                          <SortHeader label={customersPage.columnBalance} active={sorting.sort === "open_balance"} order={sorting.order} align="right" onSort={sortBy("open_balance")} />
                          <SortHeader label={customersPage.columnInvoices} active={sorting.sort === "invoice_count"} order={sorting.order} align="right" onSort={sortBy("invoice_count")} />
                          <TableHead scope="col">{customersPage.columnStatus}</TableHead>
                          <TableHead className="w-12" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {page.rows.map((row) => (
                          <TableRow key={row.customer.customer_id} data-row={row.customer.customer_id} {...rowLink(`/sales/customers/${row.customer.customer_id}`)}>
                            <TableCell className="max-w-64">
                              <CustomerLink row={row} />
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-muted-foreground">{row.customer.phone_number ?? NO_FIGURE}</TableCell>
                            <TableCell className="max-w-56 truncate text-muted-foreground" title={row.customer.email ?? undefined}>
                              {row.customer.email ?? NO_FIGURE}
                            </TableCell>
                            <TableCell className="text-right">
                              <Balance row={row} />
                            </TableCell>
                            <TableCell className="text-right font-numeric tabular-nums">{row.totals.invoice_count}</TableCell>
                            <TableCell>
                              <CustomerStatus row={row} />
                            </TableCell>
                            <TableCell className="w-12 text-right">
                              <CustomerMenu row={row} canAdmin={viewer.canAdminCustomers} dialog={dialog} actions={actions} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y md:hidden">
                    {page.rows.map((row) => (
                      <li key={row.customer.customer_id} data-row={row.customer.customer_id} className="flex flex-col gap-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <CustomerLink row={row} />
                            <span className="truncate text-xs text-muted-foreground">{[row.customer.phone_number, row.customer.email].filter(Boolean).join(" · ") || NO_FIGURE}</span>
                          </div>
                          <CustomerMenu row={row} canAdmin={viewer.canAdminCustomers} dialog={dialog} actions={actions} />
                        </div>
                        <div className="flex items-end justify-between gap-3">
                          <CustomerStatus row={row} />
                          <div className="flex min-w-0 flex-col items-end gap-0.5">
                            <Balance row={row} />
                            <span className="text-xs text-muted-foreground">{fill(row.totals.invoice_count === 1 ? counts.invoices.one : counts.invoices.other, { n: row.totals.invoice_count })}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <ListFooter page={page} showing={customersPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
            </>
          )}
        </section>
      </ScreenLoad>
      <CustomerDialog controller={dialog} />
      <CustomerConfirmDialogs controller={actions} />
    </div>
  );
}

function AddCustomerButton({ dialog }: { dialog: CustomerDialogController }) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <Button ref={button} type="button" className="h-10 px-4" onClick={() => dialog.openAdd(button.current)}>
      <PlusIcon aria-hidden="true" />
      {customersPage.add}
    </Button>
  );
}

function CustomerLink({ row }: { row: CustomerListRow }) {
  const name = customerDisplayName(row.customer);
  return (
    <Link
      href={`/sales/customers/${row.customer.customer_id}`}
      title={name}
      className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {name}
    </Link>
  );
}

function Balance({ row }: { row: CustomerListRow }) {
  const { open_balance, overdue_amount } = row.totals;
  return (
    <span className="flex min-w-0 flex-col items-end">
      <Money amount={open_balance} className="max-w-full truncate" />
      {overdue_amount > 0 ? (
        <span className="max-w-full truncate font-numeric text-xs tabular-nums text-destructive" data-overdue={row.customer.customer_id}>
          {fill(customersPage.overdueUnder, { amount: formatMoney(overdue_amount, "USD") })}
        </span>
      ) : null}
    </span>
  );
}

function CustomerStatus({ row }: { row: CustomerListRow }) {
  return row.customer.is_active ? <StatusBadge tone="success">{customersPage.statusActive}</StatusBadge> : <StatusBadge tone="neutral">{customersPage.statusInactive}</StatusBadge>;
}

function CustomerMenu({ row, canAdmin, dialog, actions }: { row: CustomerListRow; canAdmin: boolean; dialog: CustomerDialogController; actions: CustomerActionsController }) {
  const erased = Boolean(row.customer.anonymized_at);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger ref={trigger} render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: customerDisplayName(row.customer) })} />}>
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem className="h-10" render={<Link href={`/sales/customers/${row.customer.customer_id}`} />}>
          {customersPage.open}
        </DropdownMenuItem>
        {erased ? null : (
          <DropdownMenuItem className="h-10" onClick={() => dialog.openEdit(row.customer.customer_id, trigger.current)}>
            {customersPage.edit}
          </DropdownMenuItem>
        )}
        {erased || !canAdmin ? null : (
          <DropdownMenuItem className="h-10" onClick={() => actions.request("delete", row.customer.customer_id, trigger.current)}>
            {customersPage.delete}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What the page shows before its client screen has loaded: the heading and a skeleton */
export function CustomersFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {customersPage.title}
      </h1>
      <ListSkeleton />
    </div>
  );
}
