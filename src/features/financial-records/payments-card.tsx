"use client";

import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import type { DisplayedStatus } from "@/lib/finance-figures";
import type { Bill, BillPayment } from "@/lib/types/bills";
import { formatDay } from "@/lib/format";
import { convert, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { billActionLabels, billDetails, billsPage, fill, labels, payments as copy } from "./content";
import { EmptyCard } from "./empty-card";

export function PaymentsCard({ detail, highlight, status, actions, onRecord }: { detail: { bill: Bill; payments: BillPayment[] }; highlight: boolean; status: DisplayedStatus; actions?: (payment: BillPayment) => React.ReactNode; onRecord?: () => void }) {
  const { rows } = useFinanceRows();
  const { payments } = detail;
  const active = payments.filter((payment) => payment.status === "ACTIVE");
  const reversed = payments.length - active.length;
  return (
    <section data-slot="payments-card" data-highlight={highlight || undefined} className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5 transition-shadow", highlight && "ring-2 ring-primary")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{billDetails.payments}</h2>
        {payments.length > 0 && active.length === 0 ? <span className="text-sm text-muted-foreground">{fill(copy.nothingPaid, { n: reversed })}</span> : null}
      </div>
      {status === "DRAFT" ? (
        <EmptyCard title={billDetails.draftPayments.title} text={billDetails.draftPayments.text} />
      ) : status === "CANCELLED" && payments.length === 0 ? (
        <EmptyCard title={billDetails.cancelledPayments.title} text={billDetails.cancelledPayments.text} />
      ) : payments.length === 0 ? (
        <EmptyCard title={billDetails.nothingPaid.title} text={billDetails.nothingPaid.text}>
          {onRecord ? (
            <Button type="button" className="h-10 px-4" onClick={onRecord}>
              {billActionLabels.record_payment}
            </Button>
          ) : null}
        </EmptyCard>
      ) : (
        <ul className="flex flex-col divide-y">
          {payments.map((payment) => {
            const account = rows.accounts.find((row) => row.financial_account_id === payment.financial_account_id);
            const other = payment.original_currency === "USD" ? "KHR" : "USD";
            const isReversed = payment.status === "REVERSED";
            return (
              <li key={payment.bill_payment_id} data-payment={payment.bill_payment_id} data-status={payment.status} className={cn("flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0", isReversed && "text-muted-foreground")}>
                <div className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {formatDay(payment.payment_date)}
                    {isReversed ? <StatusBadge tone="neutral">{fill(copy.reversedOn, { date: formatDay((payment.reversed_at ?? payment.updated_at).slice(0, 10)) })}</StatusBadge> : null}
                  </span>
                  <span className="text-xs">
                    {account?.account_name ?? labels.dash}
                    {account?.account_number_last4 ? <span className="whitespace-nowrap">{` •••• ${account.account_number_last4}`}</span> : null}
                    {` · ${copy.methods[payment.payment_method]}`}
                    {payment.reference_number ? ` · ${payment.reference_number}` : ""}
                  </span>
                  {isReversed && payment.reversal_reason ? <span className="text-xs">{payment.reversal_reason}</span> : null}
                </div>
                <div className="flex items-start gap-2">
                  <span className="flex flex-col items-end text-right">
                    <Money amount={payment.original_amount} currency={payment.original_currency} className={cn("text-sm font-medium", isReversed && "line-through")} />
                    <span className="text-xs">{fill(billsPage.approx, { amount: formatMoney(convert(payment.original_amount, payment.original_currency, other, payment.exchange_rate), other) })}</span>
                  </span>
                  {actions && !isReversed ? actions(payment) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
