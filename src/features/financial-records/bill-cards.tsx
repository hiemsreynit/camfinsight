import { BanknoteIcon, CalendarClockIcon, CircleAlertIcon, ReceiptTextIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { dayDifference, formatMonth } from "@/lib/format";
import { THIS_MONTH, TODAY, type BillCards } from "@/lib/finance-figures";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { formatMoney, toKhr } from "@/lib/money";
import { cn } from "@/lib/utils";
import { billsPage, fill } from "./content";

function Approx({ usd, rate }: { usd: number; rate: number }) {
  if (usd === 0) return null;
  return <span className="font-numeric tabular-nums">{fill(billsPage.approx, { amount: formatMoney(toKhr(usd, rate), "KHR") })}</span>;
}

export function BillCardsRow({ cards }: { cards: BillCards }) {
  const { rows } = useBusinessRows();
  const rate = rows.business.exchange_rate;
  const overdueSub =
    cards.overdue.count === 0
      ? billsPage.nothingOverdue
      : fill(cards.overdue.first && daysOver(cards.overdue.first.due_date) === 1 ? billsPage.overdueSubOne : billsPage.overdueSub, {
          bill: cards.overdue.first?.bill_number ?? "",
          n: daysOver(cards.overdue.first?.due_date),
        });
  const dueSub =
    cards.due_7_days.count === 1 && cards.due_7_days.first
      ? fill(billsPage.dueSub, { bill: cards.due_7_days.first.bill_number ?? billsPage.draftBill, when: dueWhen(cards.due_7_days.first.due_date) })
      : fill(billsPage.dueSubCount, { n: cards.due_7_days.count });
  return (
    <div data-slot="bill-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label={billsPage.cardUnpaid} value={<Money amount={cards.unpaid.usd_equivalent} />} unit="USD" icon={<BanknoteIcon />}>
        <Approx usd={cards.unpaid.usd_equivalent} rate={rate} />
        <span>{fill(billsPage.unpaidSub, { n: cards.unpaid.count })}</span>
      </KpiCard>
      <KpiCard label={billsPage.cardOverdue} value={<Money amount={cards.overdue.usd_equivalent} className={cn(cards.overdue.usd_equivalent > 0 && "text-destructive")} />} unit="USD" icon={<CircleAlertIcon />} className={cn(cards.overdue.count > 0 && "border-destructive/30 bg-destructive/5")}>
        <Approx usd={cards.overdue.usd_equivalent} rate={rate} />
        <span>{overdueSub}</span>
      </KpiCard>
      <KpiCard label={billsPage.cardDue7} value={<Money amount={cards.due_7_days.usd_equivalent} />} unit="USD" icon={<CalendarClockIcon />} className={cn(cards.due_7_days.count > 0 && "border-chart-3/40 bg-chart-3/10")}>
        <Approx usd={cards.due_7_days.usd_equivalent} rate={rate} />
        <span>{dueSub}</span>
      </KpiCard>
      <KpiCard label={fill(billsPage.cardPaid, { month: formatMonth(THIS_MONTH).split(" ")[0] })} value={<Money amount={cards.paid_in_month.usd_equivalent} />} unit="USD" icon={<ReceiptTextIcon />}>
        <Approx usd={cards.paid_in_month.usd_equivalent} rate={rate} />
        <span>{fill(billsPage.paidSub, { n: cards.paid_in_month.bill_count })}</span>
      </KpiCard>
    </div>
  );
}

function daysOver(due_date: string | null | undefined): number {
  return due_date ? -dayDifference(TODAY, due_date) : 0;
}

function dueWhen(due_date: string | null | undefined): string {
  const days = due_date ? dayDifference(TODAY, due_date) : 0;
  if (days <= 0) return billsPage.dueToday;
  if (days === 1) return billsPage.dueTomorrow;
  return fill(billsPage.dueInDays, { n: days });
}
