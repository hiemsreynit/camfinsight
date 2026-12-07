"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ActivityIcon, FileTextIcon, HistoryIcon, MoreHorizontalIcon, PencilIcon, PlusIcon, ReceiptTextIcon, WalletIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { notify } from "@/components/shared/toaster";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { ChooseInvoiceDialog } from "./choose-invoice-dialog";
import { CustomerConfirmDialogs } from "./customer-confirm-dialogs";
import { CustomerDialog } from "./customer-dialog";
import { CustomerKpiCards } from "./customer-kpis";
import { customerDetails, customersPage, fill, labels, messages, notFoundText, paymentsPage, tryAgain } from "./content";
import { customerKpis } from "./figures";
import { CardsSkeleton, DetailSkeleton, RowsSkeleton } from "./list-skeleton";
import { customerDisplayName, detailView, openInvoicesOf, paymentView, queryCustomerInvoices, queryPayments, type InvoiceListRow } from "./queries";
import { PaymentTable } from "./payment-rows";
import { RecordPaymentDialog, usePaymentDialog } from "./record-payment-dialog";
import { TODAY } from "./rules";
import { useSalesRows } from "./sales-rows-provider";
import { statusLabel, statusTone } from "./status-labels";
import { useCustomerActions } from "./use-customer-actions";
import { useCustomerDialog } from "./use-customer-dialog";
import { useViewer } from "./use-viewer";
import type { Customer } from "@/lib/types/customers";
import type { CustomerActivityItem } from "@/lib/api/customers";
import {
  getCustomerAction,
  getCustomerActivityAction,
  getCustomerInvoicesAction,
  getCustomerPaymentsAction,
} from "./actions";

function toSafeDate(d?: string | null): string {
  if (!d) return "";
  return d.includes("T") ? d : `${d}T12:00:00+07:00`;
}

export function CustomerDetails({ customer_id }: { customer_id: string }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const view = useView();
  const current = detailView(view.params);
  const viewer = useViewer(null);
  const { rows, update } = useSalesRows();
  const { rows: people } = useBusinessRows();
  const { rows: finance } = useFinanceRows();
  const dialog = useCustomerDialog();
  const payment = usePaymentDialog();
  const [choosing, setChoosing] = useState(false);
  const recordButton = useRef<HTMLButtonElement>(null);
  const actions = useCustomerActions({ onDeleted: () => router.push("/sales/customers") });
  const kpiLoad = useScreenLoad({ ms: 0, failed: false });
  const invoiceLoad = useScreenLoad({ ms: 0, failed: false });
  const paymentsLoad = useScreenLoad({ ms: 0, failed: false });
  const editButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const [liveCustomer, setLiveCustomer] = useState<Customer | null>(null);
  const [activities, setActivities] = useState<CustomerActivityItem[]>([]);
  const existingInRows = rows.customers.find((row) => row.customer_id === customer_id);
  const [loading, setLoading] = useState<boolean>(!existingInRows);

  useEffect(() => {
    let active = true;
    if (customer_id) {
      void Promise.all([
        getCustomerAction(customer_id),
        getCustomerInvoicesAction(customer_id),
        getCustomerPaymentsAction(customer_id),
        getCustomerActivityAction(customer_id),
      ]).then(([custRes, invRes, payRes, actRes]) => {
        if (!active) return;
        const failures = [custRes, invRes, payRes, actRes].filter((result) => !result.ok);
        if (failures.length > 0) notify({ title: "Some customer information could not be loaded", text: failures.map((result) => result.message).join(" "), tone: "error" });
        if (custRes && custRes.ok) {
          setLiveCustomer(custRes.data);
          update((prev) => {
            const exists = prev.customers.some((c) => c.customer_id === custRes.data.customer_id);
            if (!exists) return { ...prev, customers: [custRes.data, ...prev.customers] };
            return {
              ...prev,
              customers: prev.customers.map((c) => (c.customer_id === custRes.data.customer_id ? custRes.data : c)),
            };
          });
        }
        if (actRes && actRes.ok) {
          setActivities(actRes.data);
        }
        if (invRes && invRes.ok) {
          const existingIds = new Set(invRes.data.map((i) => i.invoice_id));
          update((prev) => ({
            ...prev,
            invoices: [
              ...invRes.data,
              ...prev.invoices.filter((i) => i.customer_id !== customer_id && !existingIds.has(i.invoice_id)),
            ],
          }));
        }
        if (payRes && payRes.ok) {
          const existingIds = new Set(payRes.data.map((p) => p.payment_id));
          update((prev) => ({
            ...prev,
            payments: [
              ...payRes.data,
              ...prev.payments.filter((p) => p.customer_id !== customer_id && !existingIds.has(p.payment_id)),
            ],
          }));
        }
      }).finally(() => {
        if (active) setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, [customer_id, update]);

  const customer = liveCustomer ?? rows.customers.find((row) => row.customer_id === customer_id);
  const retry = (load: typeof kpiLoad) => () => {
    load.retry();
  };

  if (!viewer.ready || loading) return <div ref={root}><DetailSkeleton /></div>;
  if (!customer) {
    const found = notFoundText("customer");
    return <NotFoundScreen title={found.title} text={found.text} href="/sales/customers" linkLabel={customerDetails.backToCustomers} />;
  }

  const erased = Boolean(customer.anonymized_at);
  const name = customerDisplayName(customer);
  const scope = viewer.scope.branch_id;
  const kpis = customerKpis(rows, customer_id, scope, viewer.rate);
  const invoices = queryCustomerInvoices(rows, customer_id, viewer.branches, scope, current, viewer.rate);
  const payments = queryPayments(rows, paymentView(new URLSearchParams({ ...(current.page ? { page: current.page } : {}), ...(current.page_size ? { page_size: current.page_size } : {}) })), people, viewer.branches, scope, viewer.rate, customer_id, finance.accounts);
  const showBranch = scope === null;
  const openInvoices = openInvoicesOf(rows, customer_id, scope);
  const canAdmin = viewer.canAdminCustomers && !erased;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales" className="inline-flex h-10 items-center" />}>{labels.sales}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/sales/customers" className="inline-flex h-10 items-center" />}>{customersPage.title}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="block max-w-[40ch] truncate" title={name}>
                {name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 tabIndex={-1} className="min-w-0 text-2xl font-semibold wrap-anywhere outline-none">
                {name}
              </h1>
              {customer.is_active ? <StatusBadge tone="success">{customerDetails.statusActive}</StatusBadge> : <StatusBadge tone="neutral">{customerDetails.statusInactive}</StatusBadge>}
            </div>
            <p className="text-sm text-muted-foreground">{customer.created_at ? fill(customerDetails.since, { date: formatDate(customer.created_at) }) : ""}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {erased ? null : (
              <Button ref={editButton} type="button" variant="outline" className="h-10 px-4" onClick={() => dialog.openEdit(customer_id, editButton.current)}>
                <PencilIcon aria-hidden="true" />
                {customerDetails.edit}
              </Button>
            )}
            <Button ref={recordButton} type="button" variant="outline" className="h-10 px-4" disabled={openInvoices.length === 0} aria-describedby={openInvoices.length === 0 ? "record-payment-hint" : undefined} onClick={() => setChoosing(true)}>
              <WalletIcon aria-hidden="true" />
              {customerDetails.recordPayment}
            </Button>
            {openInvoices.length === 0 ? (
              <span id="record-payment-hint" data-slot="record-payment-hint" className="text-sm text-muted-foreground">
                {messages.noOpenInvoices}
              </span>
            ) : null}
            {customer.is_active ? (
              <Link href={`/sales/invoices/new?customer=${customer_id}`} className={cn(buttonVariants(), "h-10 px-4")}>
                <PlusIcon aria-hidden="true" />
                {customerDetails.createInvoice}
              </Link>
            ) : canAdmin ? (
              <Button type="button" className="h-10 px-4" onClick={() => actions.request("activate", customer_id, null)}>
                {customerDetails.activate}
              </Button>
            ) : null}
            {canAdmin ? (
              <DropdownMenu>
                <DropdownMenuTrigger ref={moreButton} render={<Button variant="outline" size="icon" className="size-10" aria-label={customerDetails.moreActions} />}>
                  <MoreHorizontalIcon aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-52">
                  {customer.is_active ? (
                    <DropdownMenuItem className="h-10" onClick={() => actions.request("deactivate", customer_id, moreButton.current)}>
                      {customerDetails.deactivate}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuItem className="h-10" onClick={() => actions.request("delete", customer_id, moreButton.current)}>
                    {customerDetails.delete}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      </div>

      <ScreenLoad state={kpiLoad.state} skeleton={<CardsSkeleton />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(kpiLoad)}>
        <CustomerKpiCards kpis={kpis} year={TODAY.slice(0, 4)} />
      </ScreenLoad>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="min-w-0 rounded-xl border bg-card">
          <Tabs value={current.tab} onValueChange={(next) => view.set({ tab: next === "invoices" ? null : String(next) })}>
            <TabsList variant="line" aria-label={customerDetails.tabs} className="h-12! w-full justify-start gap-2 overflow-x-auto border-b px-2">
              <TabsTrigger value="invoices" className="h-12! flex-none gap-2 px-3 data-active:text-primary">
                {customerDetails.invoicesTab}
                <span className="rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground" data-figure="invoice_total">
                  {invoices.total}
                </span>
              </TabsTrigger>
              <TabsTrigger value="payments" className="h-12! flex-none gap-2 px-3 data-active:text-primary">
                {customerDetails.paymentsTab}
                <span className="rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground" data-figure="payment_total">
                  {payments.total}
                </span>
              </TabsTrigger>
              <TabsTrigger value="activity" className="h-12! flex-none gap-2 px-3 data-active:text-primary">
                Activity
                <span className="rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground">
                  {activities.length}
                </span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="invoices">
              <ScreenLoad state={invoiceLoad.state} skeleton={<RowsSkeleton />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(invoiceLoad)}>
                {invoices.total === 0 ? (
                  <EmptyState icon={<FileTextIcon />} title={customerDetails.noInvoicesYet} />
                ) : (
                  <>
                    <div className="hidden md:block">
                      <Table className="min-w-[40rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                        <TableHeader>
                          <TableRow>
                            <TableHead scope="col">{customerDetails.columnInvoice}</TableHead>
                            <TableHead scope="col">{customerDetails.columnIssued}</TableHead>
                            <TableHead scope="col">{customerDetails.columnDue}</TableHead>
                            <TableHead scope="col" className="text-right">
                              {customerDetails.columnTotal}
                            </TableHead>
                            <TableHead scope="col" className="text-right">
                              {customerDetails.columnBalance}
                            </TableHead>
                            <TableHead scope="col">{customerDetails.columnStatus}</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {invoices.rows.map((row) => (
                            <TableRow key={row.invoice.invoice_id} data-row={row.invoice.invoice_id}>
                              <TableCell className="max-w-56">
                                <InvoiceLink row={row} showBranch={showBranch} />
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(toSafeDate(row.invoice.invoice_date))}</TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDate(toSafeDate(row.invoice.due_date))}</TableCell>
                              <TableCell className="max-w-36 text-right">
                                <Money amount={row.invoice.total_amount} currency={row.invoice.currency} className="block truncate" />
                              </TableCell>
                              <TableCell className="max-w-36 text-right">
                                <Balance row={row} />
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
                      {invoices.rows.map((row) => (
                        <li key={row.invoice.invoice_id} data-row={row.invoice.invoice_id} className="flex flex-col gap-2 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <InvoiceLink row={row} showBranch={showBranch} />
                            <StatusBadge tone={statusTone[row.shown]}>{statusLabel[row.shown]}</StatusBadge>
                          </div>
                          <div className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                            <span>
                              {formatDate(toSafeDate(row.invoice.invoice_date))} → {formatDate(toSafeDate(row.invoice.due_date))}
                            </span>
                            <span className="flex min-w-0 flex-col items-end text-sm">
                              <Money amount={row.invoice.total_amount} currency={row.invoice.currency} className="max-w-full truncate" />
                              <Balance row={row} />
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <ListFooter
                      page={invoices}
                      showing={customerDetails.showing}
                      labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                      onPageChange={view.setPage}
                    />
                  </>
                )}
              </ScreenLoad>
            </TabsContent>
            <TabsContent value="payments">
              <ScreenLoad state={paymentsLoad.state} skeleton={<RowsSkeleton />} errorText={messages.loadFailed} retryLabel={tryAgain} onRetry={retry(paymentsLoad)}>
                {payments.total === 0 ? (
                  <EmptyState icon={<ReceiptTextIcon />} title={messages.noPayments} />
                ) : (
                  <>
                    <PaymentTable rows={payments.rows} showCustomer={false} showBranch={showBranch} />
                    <ListFooter
                      page={payments}
                      showing={paymentsPage.showing}
                      labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                      onPageChange={view.setPage}
                    />
                  </>
                )}
              </ScreenLoad>
            </TabsContent>
            <TabsContent value="activity">
              {activities.length === 0 ? (
                <EmptyState icon={<HistoryIcon />} title="No activity recorded yet" />
              ) : (
                <ol className="flex flex-col gap-4 p-4" data-slot="customer-activity">
                  {activities.map((act, index) => (
                    <li key={act.activity_id || act.change_log_id || index} className="flex gap-3">
                      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground [&_svg]:size-4">
                        <ActivityIcon />
                      </span>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-medium wrap-anywhere">
                          {act.description || act.action}
                        </span>
                        <span className="text-xs text-muted-foreground wrap-anywhere">
                          {act.user_name || "System"} · {formatDate(act.created_at || act.change_at || new Date().toISOString())}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </TabsContent>
          </Tabs>
        </section>

        <section className="rounded-xl border bg-card p-5" aria-labelledby="customer-contact">
          <h2 id="customer-contact" className="text-base font-semibold">
            {customerDetails.contact}
          </h2>
          <dl className="mt-4 flex flex-col gap-3 text-sm">
            <ContactRow label={customerDetails.phone} value={erased ? null : customer.phone_number} field="phone_number" />
            <ContactRow label={customerDetails.email} value={erased ? null : customer.email} field="email" />
            <ContactRow label={customerDetails.address} value={erased ? null : customer.address} field="address" />
          </dl>
        </section>
      </div>

      <ChooseInvoiceDialog
        open={choosing}
        invoices={openInvoices}
        onClose={() => setChoosing(false)}
        onContinue={(invoice_id) => {
          setChoosing(false);
          payment.open(invoice_id, recordButton.current);
        }}
      />
      <RecordPaymentDialog controller={payment} />
      <CustomerDialog controller={dialog} />
      <CustomerConfirmDialogs controller={actions} />
    </div>
  );
}

function ContactRow({ label, value, field }: { label: string; value?: string | null; field: string }) {
  return (
    <div className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd data-field={field} title={value && value.trim() !== "" ? value : undefined} className={cn("truncate", !value && "text-muted-foreground")}>
        {value && value.trim() !== "" ? value : messages.notGiven}
      </dd>
    </div>
  );
}

function InvoiceLink({ row, showBranch }: { row: InvoiceListRow; showBranch: boolean }) {
  return (
    <span className="flex min-w-0 flex-col">
      <Link
        href={`/sales/invoices/${row.invoice.invoice_id}`}
        title={row.invoice.invoice_number}
        className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {row.invoice.invoice_number}
      </Link>
      {showBranch ? <span className="truncate text-xs text-muted-foreground">{row.branch_name}</span> : null}
    </span>
  );
}

function Balance({ row }: { row: InvoiceListRow }) {
  if (row.shown === "DRAFT") return <span className="text-muted-foreground">{NO_FIGURE}</span>;
  return <Money amount={row.shown === "CANCELLED" ? 0 : row.invoice.balance_due} currency={row.invoice.currency} className={cn("block max-w-full truncate", row.shown === "OVERDUE" && "text-destructive")} />;
}
