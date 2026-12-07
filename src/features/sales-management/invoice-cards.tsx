import { CircleCheckIcon, ClockIcon, FileTextIcon, HourglassIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { counts, fill, invoicesPage } from "./content";
import type { InvoiceSummary, MoneyCard } from "./figures";
import { TODAY, monthName } from "./rules";

const count = (n: number, form: { one: string; other: string }) => fill(n === 1 ? form.one : form.other, { n });

function Lines({ card, line }: { card: MoneyCard; line: string }) {
  return (
    <>
      <span className="w-full truncate font-numeric text-xs tabular-nums" data-line="khr" title={fill(invoicesPage.khrValue, { amount: formatMoney(card.amount_khr, "KHR") })}>
        {fill(invoicesPage.khrValue, { amount: formatMoney(card.amount_khr, "KHR") })}
      </span>
      <span className="w-full" data-line="count">
        {line}
      </span>
    </>
  );
}

export function InvoiceCardsRow({ summary }: { summary: InvoiceSummary }) {
  const overdueLine =
    summary.overdue.count === 0
      ? count(0, counts.invoices)
      : fill(summary.overdue.count === 1 ? invoicesPage.oldestOne : invoicesPage.oldest, { n: summary.overdue.count, d: summary.overdue.oldest_days });
  return (
    <div data-slot="invoice-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label={invoicesPage.outstanding}
        value={
          <span data-figure="outstanding" className="min-w-0 truncate">
            <Money amount={summary.outstanding.amount} />
          </span>
        }
        unit="USD"
        icon={<FileTextIcon />}
      >
        <Lines card={summary.outstanding} line={count(summary.outstanding.count, counts.openInvoices)} />
      </KpiCard>
      <KpiCard
        label={invoicesPage.overdue}
        className="border-destructive/30 bg-destructive/5"
        value={
          <span data-figure="overdue" className="min-w-0 truncate text-destructive">
            <Money amount={summary.overdue.amount} />
          </span>
        }
        unit="USD"
        icon={<ClockIcon />}
      >
        <Lines card={summary.overdue} line={overdueLine} />
      </KpiCard>
      <KpiCard
        label={invoicesPage.dueWithin7}
        className="border-chart-3/40 bg-chart-3/10"
        value={
          <span data-figure="due_within7" className="min-w-0 truncate">
            <Money amount={summary.due_within7.amount} />
          </span>
        }
        unit="USD"
        icon={<HourglassIcon />}
      >
        <Lines card={summary.due_within7} line={count(summary.due_within7.count, counts.invoices)} />
      </KpiCard>
      <KpiCard
        label={fill(invoicesPage.paidIn, { month: monthName(TODAY) })}
        value={
          <span data-figure="paid_this_month" className={cn("min-w-0 truncate")}>
            <Money amount={summary.paid_this_month.amount} />
          </span>
        }
        unit="USD"
        icon={<CircleCheckIcon />}
      >
        <Lines card={summary.paid_this_month} line={count(summary.paid_this_month.count, counts.payments)} />
      </KpiCard>
    </div>
  );
}
