import { dayDifference, formatDayMonth, formatQuantity, phnomPenhDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { AlertType, NotificationParams } from "@/lib/types/notifications";

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

const amountText = (amount: number, currency: "USD" | "KHR") =>
  currency === "KHR" ? `${formatMoney(amount, "KHR", { symbol: false })} KHR` : formatMoney(amount);

/** `2026-09` as "September 2026" */
const monthText = (report_month: string) => {
  const [year, month] = report_month.split("-");
  return `${MONTH_NAMES[Number(month) - 1]} ${year}`;
};

const providerText = { SHOPIFY: "Shopify", WEBILL365: "WeBill365", POS: "POS" } as const;

const dayText = (date: string) => formatDayMonth(`${date}T12:00:00+07:00`);

function dueText(due_date: string, created_at: string | undefined): string {
  const days = created_at === undefined ? 3 : dayDifference(phnomPenhDay(created_at), due_date);
  if (days <= 0) return "is due today";
  return days === 1 ? "is due in 1 day" : `is due in ${days} days`;
}

export function messageOf<T extends AlertType>(alert_type: T, params: NotificationParams[T], created_at?: string): string {
  const p = params as NotificationParams[AlertType];
  switch (alert_type) {
    case "DUE_DATE": {
      const d = p as NotificationParams["DUE_DATE"];
      const amount = amountText(d.amount, d.currency);
      const when = d.due_state === "DUE_SOON" ? dueText(d.due_date, created_at) : "is overdue";
      return d.record_kind === "BILL"
        ? `Bill ${d.number} from ${d.counterparty_name} ${when} (${amount}).`
        : `Invoice ${d.number} for ${d.counterparty_name} ${when} (${amount}).`;
    }
    case "STOCK": {
      const d = p as NotificationParams["STOCK"];
      return `${d.item_name} is low: ${formatQuantity(d.quantity)} left (minimum ${formatQuantity(d.minimum_stock)}).`;
    }
    case "IMPORT": {
      const d = p as NotificationParams["IMPORT"];
      if (d.import_status === "COMPLETED") return `${d.source_name} was imported.`;
      if (d.import_status === "NEEDS_REVIEW") return `${d.source_name} is ready for review.`;
      return `${d.source_name} couldn't be imported.`;
    }
    case "MONTHLY_REPORT": {
      const d = p as NotificationParams["MONTHLY_REPORT"];
      return `Your ${monthText(d.report_month)} report is ready.${d.is_complete ? "" : " Some data is missing."}`;
    }
    case "UNMATCHED_LINES": {
      const d = p as NotificationParams["UNMATCHED_LINES"];
      return d.unmatched_count === 1
        ? `1 bank line from ${d.source_name} is still unmatched after 7 days.`
        : `${d.unmatched_count} bank lines from ${d.source_name} are still unmatched after 7 days.`;
    }
    case "INTEGRATION_FAILURE": {
      const d = p as NotificationParams["INTEGRATION_FAILURE"];
      return `${providerText[d.provider]} isn't working: ${d.reason}`;
    }
    case "REVENUE_DRIFT": {
      const d = p as NotificationParams["REVENUE_DRIFT"];
      return `Revenue over the last 7 days is ${Math.abs(d.drift_percent)}% ${d.drift_percent < 0 ? "below" : "above"} the forecast.`;
    }
    case "BUDGET_EXCEEDED": {
      const d = p as NotificationParams["BUDGET_EXCEEDED"];
      return `${d.category_name} spending passed its target in ${d.budget_name}.`;
    }
    case "REVIEW_SUBMITTED": {
      const d = p as NotificationParams["REVIEW_SUBMITTED"];
      return `${d.submitted_by_name} submitted the ${d.account_name} reconciliation for sign-off.`;
    }
    case "REVIEW_RETURNED": {
      const d = p as NotificationParams["REVIEW_RETURNED"];
      return `Your ${d.account_name} reconciliation was returned: ${d.review_note}`;
    }
    case "REVIEW_SIGNED_OFF": {
      const d = p as NotificationParams["REVIEW_SIGNED_OFF"];
      return `${d.signed_off_by_name} signed off your ${d.account_name} reconciliation for ${monthText(d.period_end.slice(0, 7))}.`;
    }
    case "CATEGORY_REQUEST": {
      const d = p as NotificationParams["CATEGORY_REQUEST"];
      return `${d.requested_by_name} asked for a new ${d.category_type === "INCOME" ? "income" : "expense"} category: ${d.category_name}.`;
    }
    case "INVOICE_PAID": {
      const d = p as NotificationParams["INVOICE_PAID"];
      return d.is_fully_paid
        ? `Invoice ${d.invoice_number} was paid in full by ${d.customer_name}: ${amountText(d.amount, d.currency)}.`
        : `${d.customer_name} paid ${amountText(d.amount, d.currency)} on invoice ${d.invoice_number}. ${amountText(d.balance_due, d.currency)} is still due.`;
    }
    case "DAILY_SALES": {
      const d = p as NotificationParams["DAILY_SALES"];
      const sales = d.sales_count === 1 ? "1 sale" : `${d.sales_count} sales`;
      const top = d.top_item_name === null ? "" : ` Top item: ${d.top_item_name}.`;
      return `Sales on ${dayText(d.date)}: ${sales}, ${formatMoney(d.revenue_usd)}.${top}`;
    }
  }
  throw new Error(`No message template for ${alert_type}`);
}
