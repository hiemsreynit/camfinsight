"use client";

import Link from "next/link";
import { WarningNotice } from "@/components/shared/warning-notice";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { formatMoney } from "@/lib/money";
import { formatQuantity } from "@/lib/format";
import type { Customer } from "@/lib/types/customers";
import type { Invoice, InvoiceItem } from "@/lib/types/invoices";
import { fill, invoiceForm, messages } from "./content";
import { daysOverdue, overdueInvoiceOf, shortLines, shownStatus } from "./rules";

export function InvoiceAlerts({ invoice, lines, customer, scoped, branchName }: { invoice: Invoice; lines: InvoiceItem[]; customer: Customer | undefined; scoped: Invoice[]; branchName: string }) {
  const { rows: items } = useItemRows();
  const other = overdueInvoiceOf(scoped, invoice.customer_id, invoice.invoice_id);
  const inactive = customer !== undefined && !customer.is_active;
  const short = invoice.status === "DRAFT" ? shortLines(items, invoice.branch_id, lines) : [];
  const overdue = shownStatus(invoice) === "OVERDUE";
  const days = daysOverdue(invoice);
  if (!other && !inactive && short.length === 0 && !overdue) return null;
  return (
    <div data-slot="invoice-alerts" className="flex flex-col gap-3">
      {other ? (
        <WarningNotice>
          <div className="flex items-start justify-between gap-3" data-alert="CUSTOMER_HAS_OVERDUE">
            <p className="min-w-0 text-sm">
              {fill(daysOverdue(other) === 1 ? messages.customerOverdue.one : messages.customerOverdue.other, {
                invoice_number: other.invoice_number,
                balance: formatMoney(other.balance_due, other.currency),
                n: daysOverdue(other),
              })}
            </p>
            <Link href={`/sales/invoices/${other.invoice_id}`} className="shrink-0 rounded-sm text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
              {invoiceForm.view}
            </Link>
          </div>
        </WarningNotice>
      ) : null}
      {inactive ? (
        <WarningNotice>
          <p className="text-sm" data-alert="CUSTOMER_INACTIVE">
            {invoice.status === "DRAFT" ? messages.customerInactive : messages.customerInactiveHint}
          </p>
        </WarningNotice>
      ) : null}
      {short.length > 0 ? (
        <WarningNotice>
          <div className="flex flex-col gap-1" data-alert="STOCK_SHORT">
            {short.map((line) => (
              <p key={line.item_id} className="text-sm">
                {fill(messages.notEnoughStock, { branch_name: branchName, item_name: line.item_name, available: formatQuantity(line.available) })}
              </p>
            ))}
          </div>
        </WarningNotice>
      ) : null}
      {overdue ? (
        <WarningNotice>
          <p className="text-sm" data-alert="OVERDUE">
            {fill(days === 1 ? messages.statusLine.overdueOne : messages.statusLine.overdue, { n: days })}
          </p>
        </WarningNotice>
      ) : null}
    </div>
  );
}
