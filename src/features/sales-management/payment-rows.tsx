"use client";

import Link from "next/link";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { methodNames } from "./payment-labels";
import { dayOf } from "./rules";
import { paymentsPage } from "./content";
import type { PaymentListRow } from "./queries";

export function PaymentTable({ rows, showCustomer, showBranch }: { rows: PaymentListRow[]; showCustomer: boolean; showBranch: boolean }) {
  return (
    <>
      <div className="hidden md:block">
        <Table className="min-w-[56rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{paymentsPage.columnDate}</TableHead>
              <TableHead scope="col">{paymentsPage.columnInvoice}</TableHead>
              {showCustomer ? <TableHead scope="col">{paymentsPage.columnCustomer}</TableHead> : null}
              <TableHead scope="col">{paymentsPage.columnPaidBy}</TableHead>
              <TableHead scope="col">{paymentsPage.columnReference}</TableHead>
              <TableHead scope="col" className="text-right">
                {paymentsPage.columnAmount}
              </TableHead>
              <TableHead scope="col">{paymentsPage.columnRecordedBy}</TableHead>
              {showBranch ? <TableHead scope="col">{paymentsPage.columnBranch}</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.payment.payment_id} data-row={row.payment.payment_id}>
                <TableCell className="whitespace-nowrap">
                  <span className="flex flex-col items-start gap-1">
                    <span className="text-muted-foreground">{dayOf(row.payment.payment_date)}</span>
                    <Reversed row={row} />
                  </span>
                </TableCell>
                <TableCell className="max-w-48">
                  <InvoiceLink row={row} />
                </TableCell>
                {showCustomer ? (
                  <TableCell className="max-w-56">
                    <span className="block truncate text-sm" title={row.customer_name}>
                      {row.customer_name}
                    </span>
                  </TableCell>
                ) : null}
                <TableCell className="max-w-56">
                  <PaidBy row={row} />
                </TableCell>
                <TableCell className="max-w-40 truncate text-muted-foreground" title={row.payment.reference_number ?? undefined}>
                  {row.payment.reference_number ?? paymentsPage.noReference}
                </TableCell>
                <TableCell className="max-w-44 text-right">
                  <Amount row={row} />
                </TableCell>
                <TableCell className="max-w-40 truncate" data-cell="recorded-by">
                  {row.recorded_by ?? paymentsPage.recordedAutomatically}
                </TableCell>
                {showBranch ? <TableCell className="whitespace-nowrap">{row.branch_name}</TableCell> : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={row.payment.payment_id} data-row={row.payment.payment_id} className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <InvoiceLink row={row} />
                {showCustomer ? <span className="truncate text-xs text-muted-foreground">{row.customer_name}</span> : null}
              </div>
              <Reversed row={row} />
            </div>
            <div className="flex items-end justify-between gap-3">
              <span className="flex min-w-0 flex-col text-xs text-muted-foreground">
                <span>{dayOf(row.payment.payment_date)}</span>
                <PaidBy row={row} />
                {row.payment.reference_number ? <span className="truncate">{row.payment.reference_number}</span> : null}
                <span>{[row.recorded_by ?? paymentsPage.recordedAutomatically, showBranch ? row.branch_name : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="min-w-0 text-sm">
                <Amount row={row} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Reversed({ row }: { row: PaymentListRow }) {
  return row.payment.status === "REVERSED" ? <StatusBadge tone="danger">{paymentsPage.reversed}</StatusBadge> : null;
}

function InvoiceLink({ row }: { row: PaymentListRow }) {
  return (
    <Link
      href={`/sales/invoices/${row.payment.invoice_id}`}
      title={row.invoice_number}
      className="-my-2.5 block max-w-full truncate rounded-sm py-2.5 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {row.invoice_number}
    </Link>
  );
}

function PaidBy({ row }: { row: PaymentListRow }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate text-sm">{methodNames[row.payment.payment_method]}</span>
      <span className="truncate text-xs text-muted-foreground" title={row.account_name}>
        {row.account_name}
      </span>
    </span>
  );
}

function Amount({ row }: { row: PaymentListRow }) {
  return (
    <span className="flex min-w-0 flex-col items-end" data-cell={`amount-${row.payment.payment_id}`}>
      <Money amount={row.payment.amount} currency={row.payment.currency} className="max-w-full truncate" />
      {row.payment.currency === "KHR" ? <Money amount={row.usd} className="max-w-full truncate text-xs text-muted-foreground" /> : null}
    </span>
  );
}
