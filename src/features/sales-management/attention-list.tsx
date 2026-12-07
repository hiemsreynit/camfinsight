"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRightIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { messages, overviewPage } from "./content";
import type { OverviewFigures } from "./figures";
import { customerDisplayName } from "./queries";
import { dayOf, shownStatus } from "./rules";
import { statusLabel, statusTone } from "./status-labels";
import type { Customer } from "@/lib/types/customers";

export function AttentionList({ rows, customers }: { rows: OverviewFigures["invoices_needing_attention"]; customers: Customer[] }) {
  const router = useRouter();
  const nameOf = (customer_id: string) => {
    const customer = customers.find((row) => row.customer_id === customer_id);
    return customer ? customerDisplayName(customer) : "";
  };
  return (
    <section data-slot="attention" aria-labelledby="sales-attention" className="flex min-w-0 flex-col rounded-xl border bg-card">
      <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
        <div>
          <h2 id="sales-attention" className="text-base font-semibold">
            {overviewPage.attention}
          </h2>
          <p className="text-sm text-muted-foreground">{overviewPage.attentionSubtitle}</p>
        </div>
        <Link href="/sales/invoices" className="inline-flex h-10 items-center gap-1.5 rounded-sm text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
          {overviewPage.viewAll}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="border-t px-4 py-10 text-center text-sm text-muted-foreground" data-slot="attention-empty">
          {messages.noInvoicesNeedAttention}
        </p>
      ) : (
        <>
          <div className="hidden border-t md:block">
            <Table className="min-w-[40rem] [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{overviewPage.columnInvoice}</TableHead>
                  <TableHead scope="col">{overviewPage.columnCustomer}</TableHead>
                  <TableHead scope="col">{overviewPage.columnDue}</TableHead>
                  <TableHead scope="col" className="text-right">
                    {overviewPage.columnBalance}
                  </TableHead>
                  <TableHead scope="col">{overviewPage.columnStatus}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map(({ invoice, usd_balance }) => {
                  const shown = shownStatus(invoice);
                  return (
                    <TableRow key={invoice.invoice_id} data-row={invoice.invoice_id} className="cursor-pointer" onClick={() => router.push(`/sales/invoices/${invoice.invoice_id}`)}>
                      <TableCell className="max-w-48">
                        <InvoiceLink id={invoice.invoice_id} number={invoice.invoice_number} />
                      </TableCell>
                      <TableCell className="max-w-56">
                        <span className="block truncate text-sm" title={nameOf(invoice.customer_id)}>
                          {nameOf(invoice.customer_id)}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{dayOf(invoice.due_date)}</TableCell>
                      <TableCell className="max-w-40 text-right">
                        <Balance usd={usd_balance} invoice={invoice} overdue={shown === "OVERDUE"} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={statusTone[shown]}>{statusLabel[shown]}</StatusBadge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <ul className="divide-y border-t md:hidden">
            {rows.map(({ invoice, usd_balance }) => {
              const shown = shownStatus(invoice);
              return (
                <li key={invoice.invoice_id} data-row={invoice.invoice_id} className="flex cursor-pointer flex-col gap-2 p-4" onClick={() => router.push(`/sales/invoices/${invoice.invoice_id}`)}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <InvoiceLink id={invoice.invoice_id} number={invoice.invoice_number} />
                      <span className="truncate text-xs text-muted-foreground">{nameOf(invoice.customer_id)}</span>
                    </div>
                    <StatusBadge tone={statusTone[shown]}>{statusLabel[shown]}</StatusBadge>
                  </div>
                  <div className="flex items-end justify-between gap-3 text-xs text-muted-foreground">
                    <span>{dayOf(invoice.due_date)}</span>
                    <span className="min-w-0 text-sm text-foreground">
                      <Balance usd={usd_balance} invoice={invoice} overdue={shown === "OVERDUE"} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function InvoiceLink({ id, number }: { id: string; number: string }) {
  return (
    <Link
      href={`/sales/invoices/${id}`}
      title={number}
      onClick={(event) => event.stopPropagation()}
      className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {number}
    </Link>
  );
}

function Balance({ usd, invoice, overdue }: { usd: number; invoice: { currency: "USD" | "KHR"; balance_due: number }; overdue: boolean }) {
  return (
    <span className="flex min-w-0 flex-col items-end" data-cell="balance">
      <Money amount={usd} className={overdue ? "max-w-full truncate text-destructive" : "max-w-full truncate"} />
      {invoice.currency === "KHR" ? <Money amount={invoice.balance_due} currency="KHR" className="max-w-full truncate text-xs text-muted-foreground" /> : null}
    </span>
  );
}
