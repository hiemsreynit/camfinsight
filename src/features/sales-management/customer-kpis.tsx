import { ClockIcon, FileTextIcon, TimerIcon, WalletIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { NO_FIGURE } from "@/lib/money";
import { counts, customerDetails, fill } from "./content";
import type { CustomerKpis } from "./figures";

const count = (n: number, form: { one: string; other: string }) => fill(n === 1 ? form.one : form.other, { n });

export function CustomerKpiCards({ kpis, year }: { kpis: CustomerKpis; year: string }) {
  return (
    <div data-slot="customer-kpis" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label={customerDetails.openBalance}
        value={
          <span data-figure="open_balance" className="min-w-0 truncate">
            <Money amount={kpis.open_balance} />
          </span>
        }
        unit="USD"
        icon={<WalletIcon />}
      >
        {count(kpis.open_count, counts.openInvoices)}
      </KpiCard>
      <KpiCard
        label={customerDetails.overdue}
        value={
          <span data-figure="overdue" className="min-w-0 truncate">
            <Money amount={kpis.overdue_amount} />
          </span>
        }
        unit="USD"
        icon={<ClockIcon />}
      >
        {count(kpis.overdue_count, counts.overdueInvoices)}
      </KpiCard>
      <KpiCard
        label={fill(customerDetails.invoicedIn, { year })}
        value={
          <span data-figure="invoiced" className="min-w-0 truncate">
            <Money amount={kpis.invoiced_this_year} />
          </span>
        }
        unit="USD"
        icon={<FileTextIcon />}
      >
        {count(kpis.invoiced_this_year_count, counts.invoices)}
      </KpiCard>
      <KpiCard
        label={customerDetails.averageDays}
        value={<span data-figure="average_days">{kpis.average_days_to_pay ?? NO_FIGURE}</span>}
        unit={kpis.average_days_to_pay === null ? undefined : customerDetails.days}
        icon={<TimerIcon />}
      >
        {kpis.paid_count === 0 ? null : count(kpis.paid_count, counts.paidInvoices)}
      </KpiCard>
    </div>
  );
}
