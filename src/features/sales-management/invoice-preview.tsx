"use client";

import { StatusBadge } from "@/components/shared/status-badge";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import type { Business } from "@/lib/types/business-and-branches";
import type { Customer } from "@/lib/types/customers";
import type { Invoice, InvoiceItem } from "@/lib/types/invoices";
import { InvoiceDocument } from "./invoice-live-preview";
import { useInvoiceTemplate } from "./invoice-template";
import { otherCurrencyTotal, shownStatus } from "./rules";
import { statusLabel, statusTone } from "./status-labels";

export function InvoicePreview({
  invoice,
  lines,
  customer,
  branchName,
  business,
  rate,
  pay,
}: {
  invoice: Invoice;
  lines: InvoiceItem[];
  customer: Customer | undefined;
  branchName: string;
  business: Business;
  rate: number;
  /** The KHQR of the invoice's bill, when it has one */
  pay?: { khqrSvg: string; billNo: string | null };
}) {
  const { rows: items } = useItemRows();
  const [template] = useInvoiceTemplate(business.business_id);
  const shown = shownStatus(invoice);
  const other = otherCurrencyTotal(invoice.total_amount, invoice.currency, rate);
  const skuOf = (item_id: string | null | undefined) => (item_id ? (items.items.find((item) => item.item_id === item_id)?.sku ?? null) : null);
  return (
    <div data-slot="invoice-preview" className="rounded-xl bg-muted/40 p-3 sm:p-6">
      <InvoiceDocument
        business={business}
        number={invoice.invoice_number}
        customer={customer}
        issued={invoice.invoice_date}
        due={invoice.due_date}
        branchName={branchName}
        currency={invoice.currency}
        lines={lines.map((line) => ({ key: line.invoice_item_id, description: line.description, sku: skuOf(line.item_id), quantity: line.quantity, price: line.unit_price, amount: line.line_total }))}
        subtotal={invoice.subtotal ?? 0}
        discount={invoice.discount_amount ?? 0}
        tax={invoice.tax_amount ?? 0}
        total={invoice.total_amount ?? 0}
        other={other}
        rate={rate}
        notes={invoice.notes ?? ""}
        template={template}
        pay={pay}
        amountPaid={invoice.amount_paid ?? 0}
        status={<StatusBadge tone={statusTone[shown]} className={template === "modern" ? "w-fit border-transparent bg-white text-neutral-900" : "w-fit"}>{statusLabel[shown]}</StatusBadge>}
      />
    </div>
  );
}
