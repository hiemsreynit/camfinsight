"use client";

import Link from "next/link";
import { SaveIcon, SendIcon, WalletCardsIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { TextField } from "@/components/shared/text-field";
import { WarningNotice } from "@/components/shared/warning-notice";
import { buttonVariants } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { Customer } from "@/lib/types/customers";
import type { Currency } from "@/lib/types/financial-accounts";
import type { Invoice } from "@/lib/types/invoices";
import { cn } from "@/lib/utils";
import { fill, invoiceForm, labels, messages } from "./content";
import { daysOverdue } from "./rules";

export function InvoiceSummary({
  currency,
  subtotal,
  total,
  other,
  rate,
  discount,
  tax,
  errors,
  pending,
  disabled,
  onDiscount,
  onTax,
  onReview,
  onSaveDraft,
}: {
  currency: Currency;
  subtotal: number;
  total: number;
  other: { amount: number; currency: Currency };
  rate: number;
  discount: string;
  tax: string;
  errors: { discount?: string; tax?: string };
  /** Which button waits for its answer */
  pending: "review" | "draft" | null;
  disabled: boolean;
  onDiscount: (value: string) => void;
  onTax: (value: string) => void;
  onReview: () => void;
  onSaveDraft: () => void;
}) {
  const busy = pending !== null;
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-2xl border bg-card p-5 shadow-xs sm:p-6" aria-labelledby="invoice-summary">
      <header className="flex items-center gap-3">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <WalletCardsIcon aria-hidden="true" className="size-[18px]" />
        </span>
        <h2 id="invoice-summary" className="text-base font-semibold">
          <span className="mr-1.5 text-primary/70 tabular-nums">5.</span>
          {invoiceForm.summary}
        </h2>
      </header>
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{invoiceForm.subtotal}</dt>
          <dd data-figure="subtotal" className="min-w-0 truncate">
            <Money amount={subtotal} currency={currency} />
          </dd>
        </div>
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          name="discount_amount"
          compact
          label={invoiceForm.discount}
          inputMode="decimal"
          autoComplete="off"
          value={discount}
          disabled={disabled}
          error={errors.discount}
          onChange={(event) => onDiscount(event.target.value)}
        />
        <TextField
          name="tax_amount"
          compact
          label={invoiceForm.tax}
          inputMode="decimal"
          autoComplete="off"
          value={tax}
          disabled={disabled}
          error={errors.tax}
          onChange={(event) => onTax(event.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1 rounded-xl bg-primary/5 p-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-base font-semibold">{invoiceForm.total}</span>
          <span className="flex min-w-0 items-baseline gap-1.5 font-numeric text-2xl font-semibold tabular-nums" data-figure="total" title={formatMoney(total, currency)}>
            <span className="min-w-0 truncate">{formatMoney(total, currency)}</span>
            <span className="text-xs font-medium text-muted-foreground">{currency}</span>
          </span>
        </div>
        <p className="text-right text-xs text-muted-foreground" data-figure="other">
          {fill(labels.otherCurrency, { amount: formatMoney(other.amount, other.currency), rate: String(rate).replace(/\B(?=(\d{3})+(?!\d))/g, ",") })}
        </p>
      </div>
      <div className="flex flex-col gap-2 pt-1">
        <PendingButton type="button" compact pending={pending === "draft"} disabled={busy || disabled} className="w-full" onClick={onSaveDraft}>
          <SaveIcon aria-hidden="true" />
          {invoiceForm.saveDraft}
        </PendingButton>
        <PendingButton type="button" compact variant="outline" pending={pending === "review"} disabled={busy || disabled} className="w-full" onClick={onReview}>
          <SendIcon aria-hidden="true" />
          {invoiceForm.review}
        </PendingButton>
        <Link href="/sales/invoices" className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4 text-muted-foreground")} aria-disabled={busy || undefined} tabIndex={busy ? -1 : undefined}>
          {invoiceForm.cancel}
        </Link>
      </div>
    </section>
  );
}

export function BillTo({ customer }: { customer: Customer }) {
  const contact = [customer.phone_number, customer.email].filter((value): value is string => Boolean(value && value.trim() !== ""));
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-5" aria-labelledby="invoice-bill-to">
      <h2 id="invoice-bill-to" className="text-base font-semibold">
        {invoiceForm.billTo}
      </h2>
      <p className="text-sm font-medium wrap-anywhere" data-bill="name">
        {customer.customer_name}
      </p>
      <p className="text-sm text-muted-foreground wrap-anywhere" data-bill="address">
        {customer.address && customer.address.trim() !== "" ? customer.address : messages.notGiven}
      </p>
      <p className="text-sm text-muted-foreground wrap-anywhere" data-bill="contact">
        {contact.length > 0 ? contact.join(" · ") : messages.notGiven}
      </p>
    </section>
  );
}

export function OverdueWarning({ invoice }: { invoice: Invoice }) {
  const days = daysOverdue(invoice);
  return (
    <WarningNotice>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-sm" data-slot="overdue-warning">
          {fill(days === 1 ? messages.customerOverdue.one : messages.customerOverdue.other, { invoice_number: invoice.invoice_number, balance: formatMoney(invoice.balance_due, invoice.currency), n: days })}
        </p>
        <Link href={`/sales/invoices/${invoice.invoice_id}`} className="shrink-0 rounded-sm text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
          {invoiceForm.view}
        </Link>
      </div>
    </WarningNotice>
  );
}
