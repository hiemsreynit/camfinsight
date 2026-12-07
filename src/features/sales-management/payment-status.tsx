"use client";

import { CalendarClockIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { Progress } from "@/components/ui/progress";
import { NO_FIGURE } from "@/lib/money";
import type { Invoice } from "@/lib/types/invoices";
import { fill, invoiceDetails, messages, overpaidNote } from "./content";
import { formatMoney } from "@/lib/money";
import { lastPaymentDate } from "./figures";
import { daysBetween, dayOf, shownStatus, TODAY } from "./rules";

/** The date of the last active payment of an invoice, which made it `PAID` */
export const paidOnDate = lastPaymentDate;

export function paymentLine(invoice: Pick<Invoice, "status" | "due_date">, paidOn: string | null, today: string = TODAY): string {
  const shown = shownStatus(invoice, today);
  if (shown === "PAID" || shown === "OVERPAID") return fill(messages.statusLine.paid, { date: paidOn ? dayOf(paidOn) : "" });
  const days = daysBetween(today, invoice.due_date);
  if (days === 0) return messages.dueToday;
  if (days < 0) return fill(days === -1 ? messages.statusLine.overdueOne : messages.statusLine.overdue, { n: -days });
  return fill(days === 1 ? messages.statusLine.dueOne : messages.statusLine.due, { n: days, due_date: dayOf(invoice.due_date) });
}

export function PaymentStatus({ invoice, paidOn }: { invoice: Invoice; paidOn: string | null }) {
  const draft = invoice.status === "DRAFT";
  const share = invoice.total_amount > 0 ? Math.min(100, (invoice.amount_paid / invoice.total_amount) * 100) : 0;
  return (
    <section data-slot="payment-status" className="flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="invoice-payment-status">
      <h2 id="invoice-payment-status" className="text-base font-semibold">
        {invoiceDetails.paymentStatus}
      </h2>
      <dl className="grid grid-cols-3 gap-3 text-sm">
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground">{invoiceDetails.total}</dt>
          <dd className="min-w-0 truncate font-medium" data-figure="status-total">
            <Money amount={invoice.total_amount} currency={invoice.currency} />
          </dd>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground">{invoiceDetails.paid}</dt>
          <dd className="min-w-0 truncate font-medium" data-figure="status-paid">
            <Money amount={invoice.amount_paid} currency={invoice.currency} />
          </dd>
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-muted-foreground">{invoiceDetails.balance}</dt>
          <dd className="min-w-0 truncate font-medium" data-figure="status-balance">
            {draft ? NO_FIGURE : <Money amount={invoice.balance_due} currency={invoice.currency} />}
          </dd>
        </div>
      </dl>
      <Progress value={share} aria-label={invoiceDetails.progress} />
      <p className="flex items-center gap-2 text-sm text-muted-foreground" data-slot="payment-line">
        <CalendarClockIcon aria-hidden="true" className="size-4 shrink-0" />
        {paymentLine(invoice, paidOn)}
      </p>
      {invoice.status === "OVERPAID" ? (
        <p className="text-sm font-medium text-foreground" data-slot="overpaid-note">
          {fill(overpaidNote, { amount: formatMoney(invoice.amount_paid - invoice.total_amount, invoice.currency) })}
        </p>
      ) : null}
    </section>
  );
}
