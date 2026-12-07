import type { ItemRows } from "@/features/item-management/item-rows";
import { phnomPenhDay } from "@/lib/format";
import type { Invoice } from "@/lib/types/invoices";
import type { Payment } from "@/lib/types/payments";
import { daysBetween, daysOverdue, isOpen, monthOf, monthShort, otherCurrencyTotal, round2, shownStatus, TODAY, usdEquivalent } from "./rules";
import type { SalesRows } from "./sales-rows";

const inBranch = (branch_id: string, scopeBranch: string | null) => scopeBranch === null || branch_id === scopeBranch;

/** The invoices the viewer's scope covers */
export const invoicesIn = (rows: SalesRows, scopeBranch: string | null): Invoice[] => rows.invoices.filter((invoice) => inBranch(invoice.branch_id, scopeBranch));

/** The payments the viewer's scope covers */
export const paymentsIn = (rows: SalesRows, scopeBranch: string | null): Payment[] => rows.payments.filter((payment) => inBranch(payment.branch_id, scopeBranch));

export const usdOf = (invoice: Pick<Invoice, "currency">, amount: number, rate: number) => usdEquivalent(amount, invoice.currency, rate);

export const paymentUsd = (payment: Payment, rate: number) => usdEquivalent(payment.amount, payment.currency, payment.exchange_rate ?? rate);

const sumUsd = (values: number[]) => round2(values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100);

export const openInvoiceCount = (rows: SalesRows, scopeBranch: string | null, today: string = TODAY) => invoicesIn(rows, scopeBranch).filter((invoice) => isOpen(invoice, today)).length;

/** A card: USD, its value in riel at today's rate, and a count */
export type MoneyCard = { amount: number; amount_khr: number; count: number };

export type InvoiceSummary = {
  /** Open invoices' `balance_due`, as of today */
  outstanding: MoneyCard;
  /** Overdue by shown status, with the oldest in days */
  overdue: MoneyCard & { oldest_days: number };
  /** Open invoices that aren't overdue and are due 0 – 7 days from today */
  due_within7: MoneyCard;
  /** `ACTIVE` RECEIVED payments dated in the current month, in USD; its count is payments */
  paid_this_month: MoneyCard;
};

const card = (amount: number, count: number, rate: number): MoneyCard => ({ amount, amount_khr: otherCurrencyTotal(amount, "USD", rate).amount, count });

export function invoiceSummary(rows: SalesRows, scopeBranch: string | null, rate: number, today: string = TODAY): InvoiceSummary {
  const open = invoicesIn(rows, scopeBranch).filter((invoice) => isOpen(invoice, today));
  const balance = (list: Invoice[]) => sumUsd(list.map((invoice) => usdOf(invoice, invoice.balance_due, rate)));
  const overdue = open.filter((invoice) => shownStatus(invoice, today) === "OVERDUE");
  const due = open.filter((invoice) => {
    const away = daysBetween(today, invoice.due_date);
    return shownStatus(invoice, today) !== "OVERDUE" && away >= 0 && away <= 7;
  });
  const paid = paymentsIn(rows, scopeBranch).filter((payment) => payment.payment_type === "RECEIVED" && payment.status === "ACTIVE" && monthOf(payment.payment_date) === monthOf(today));
  return {
    outstanding: card(balance(open), open.length, rate),
    overdue: { ...card(balance(overdue), overdue.length, rate), oldest_days: Math.max(0, ...overdue.map((invoice) => daysOverdue(invoice, today))) },
    due_within7: card(balance(due), due.length, rate),
    paid_this_month: card(sumUsd(paid.map((payment) => paymentUsd(payment, rate))), paid.length, rate),
  };
}

export type CustomerTotals = {
  /** USD, open invoices' `balance_due` */
  open_balance: number;
  open_count: number;
  /** USD, overdue by shown status */
  overdue_amount: number;
  overdue_count: number;
  /** Every invoice in scope, whatever its status: the number Delete counts too (Q3) */
  invoice_count: number;
};

export function customerTotals(rows: SalesRows, customer_id: string, scopeBranch: string | null, rate: number, today: string = TODAY): CustomerTotals {
  const mine = invoicesIn(rows, scopeBranch).filter((invoice) => invoice.customer_id === customer_id);
  const open = mine.filter((invoice) => isOpen(invoice, today));
  const overdue = open.filter((invoice) => shownStatus(invoice, today) === "OVERDUE");
  const usd = (list: Invoice[]) => sumUsd(list.map((invoice) => usdOf(invoice, invoice.balance_due, rate)));
  return { open_balance: usd(open), open_count: open.length, overdue_amount: usd(overdue), overdue_count: overdue.length, invoice_count: mine.length };
}

/** The date of the last active payment of an invoice, the one that made it `PAID`, or null */
export const lastPaymentDate = (payments: Payment[], invoice_id: string): string | null =>
  payments.filter((payment) => payment.invoice_id === invoice_id && payment.status === "ACTIVE").map((payment) => payment.payment_date).sort().at(-1) ?? null;

/** The whole days from an invoice's `invoice_date` to the payment that made it `PAID`, or null when it isn't paid */
export function daysToPay(rows: SalesRows, invoice: Invoice): number | null {
  if (invoice.status !== "PAID" && invoice.status !== "OVERPAID") return null;
  const last = lastPaymentDate(rows.payments, invoice.invoice_id);
  return last ? Math.max(0, daysBetween(invoice.invoice_date, last)) : null;
}

export type CustomerKpis = CustomerTotals & {
  /** USD of the invoices dated in the year of today that are neither `DRAFT` nor `CANCELLED` */
  invoiced_this_year: number;
  invoiced_this_year_count: number;
  /** The mean whole days to pay over the customer's `PAID` invoices in scope; null for none, shown "—" */
  average_days_to_pay: number | null;
  paid_count: number;
};

export function customerKpis(rows: SalesRows, customer_id: string, scopeBranch: string | null, rate: number, today: string = TODAY): CustomerKpis {
  const mine = invoicesIn(rows, scopeBranch).filter((invoice) => invoice.customer_id === customer_id);
  const invoiced = mine.filter((invoice) => invoice.status !== "DRAFT" && invoice.status !== "CANCELLED" && invoice.invoice_date.slice(0, 4) === today.slice(0, 4));
  const days = mine.map((invoice) => daysToPay(rows, invoice)).filter((value): value is number => value !== null);
  return {
    ...customerTotals(rows, customer_id, scopeBranch, rate, today),
    invoiced_this_year: sumUsd(invoiced.map((invoice) => usdOf(invoice, invoice.total_amount, rate))),
    invoiced_this_year_count: invoiced.length,
    average_days_to_pay: days.length === 0 ? null : Math.floor(days.reduce((sum, value) => sum + value, 0) / days.length + 0.5),
    paid_count: days.length,
  };
}

/** `2026-10` before: `2026-09`, and December of the year before January */
export function previousMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}

export type PaymentKpis = {
  /** USD of the month's `ACTIVE` RECEIVED payments */
  received: number;
  received_change: number | null;
  /** How many payments the month has */
  count: number;
  /** This month's count less last month's */
  count_change: number;
  /** The mean whole days to pay over the invoices paid this month; null for none, shown "—" */
  average_days: number | null;
  paid_invoice_count: number;
};

const activeReceived = (payments: Payment[]) => payments.filter((payment) => payment.payment_type === "RECEIVED" && payment.status === "ACTIVE");

export function paymentKpis(rows: SalesRows, scopeBranch: string | null, rate: number, today: string = TODAY): PaymentKpis {
  const month = monthOf(today);
  const inScope = activeReceived(paymentsIn(rows, scopeBranch));
  const sumOf = (list: Payment[]) => sumUsd(list.map((payment) => paymentUsd(payment, rate)));
  const mine = inScope.filter((payment) => monthOf(payment.payment_date) === month);
  const before = inScope.filter((payment) => monthOf(payment.payment_date) === previousMonth(month));
  const received = sumOf(mine);
  const last = sumOf(before);
  const paidThisMonth = invoicesIn(rows, scopeBranch).filter((invoice) => {
    const on = invoice.status === "PAID" || invoice.status === "OVERPAID" ? lastPaymentDate(rows.payments, invoice.invoice_id) : null;
    return on !== null && monthOf(on) === month;
  });
  const days = paidThisMonth.map((invoice) => daysToPay(rows, invoice)).filter((value): value is number => value !== null);
  return {
    received,
    received_change: last > 0 ? Math.round(((received - last) / last) * 1000) / 10 : null,
    count: mine.length,
    count_change: mine.length - before.length,
    average_days: days.length === 0 ? null : Math.floor(days.reduce((sum, value) => sum + value, 0) / days.length + 0.5),
    paid_invoice_count: days.length,
  };
}

export const FIRST_MONTH = "2026-03";

export function monthsUpTo(today: string = TODAY): string[] {
  const months: string[] = [];
  let month = FIRST_MONTH;
  const last = monthOf(today);
  while (month <= last) {
    months.push(month);
    month = month.slice(5, 7) === "12" ? `${Number(month.slice(0, 4)) + 1}-01` : `${month.slice(0, 5)}${String(Number(month.slice(5, 7)) + 1).padStart(2, "0")}`;
  }
  return months;
}

/** One week of a month, from Monday and clipped to the month: `start` and `end` are days, the label "5–11 Oct" (frame 01) */
export type Week = { start: string; end: string; label: string };

export function weeksOf(month: string): Week[] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const weeks: Week[] = [];
  let start = 1;
  for (let day = 1; day <= days; day++) {
    const weekday = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), day)).getUTCDay();
    if (weekday === 0 || day === days) {
      weeks.push({ start: `${month}-${String(start).padStart(2, "0")}`, end: `${month}-${String(day).padStart(2, "0")}`, label: start === day ? `${day} ${monthShort(month)}` : `${start}–${day} ${monthShort(month)}` });
      start = day + 1;
    }
  }
  return weeks;
}

export type SourceKey = "wholesale" | "walk_in" | "online";

export type OverviewFigures = {
  month: string;
  total_sales: number;
  total_sales_change_percent: number | null;
  wholesale_invoiced: number;
  wholesale_invoiced_change_percent: number | null;
  walk_in_sales: number;
  walk_in_sales_change_percent: number | null;
  online_sales: number;
  outstanding: { amount: number; open_count: number; overdue_amount: number };
  sales_by_week: (Week & { wholesale: number; walk_in: number; online: number })[];
  sales_by_source: { source: SourceKey; amount: number; share: number }[];
  invoices_needing_attention: { invoice: Invoice; days_overdue: number; usd_balance: number }[];
  top_customers: { customer_id: string; customer_name: string; invoiced_amount: number; invoice_count: number }[];
};

const changeOf = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);

export function overviewFigures(rows: SalesRows, items: ItemRows, scopeBranch: string | null, month: string, rate: number, customerName: (customer_id: string) => string, today: string = TODAY): OverviewFigures {
  const wholesale = invoicesIn(rows, scopeBranch).filter((invoice) => invoice.status !== "DRAFT" && invoice.status !== "CANCELLED");
  const sales = items.sales.filter((row) => row.sale.status === "COMPLETED" && (scopeBranch === null || row.sale.branch_id === scopeBranch));
  const wholesaleUsd = (invoice: Invoice) => usdOf(invoice, invoice.total_amount, rate);
  const inMonth = (m: string) => ({
    wholesale: wholesale.filter((invoice) => monthOf(invoice.invoice_date) === m),
    walkIn: sales.filter((row) => row.sale.source !== "SHOPIFY" && monthOf(row.sale.sale_date) === m),
    online: sales.filter((row) => row.sale.source === "SHOPIFY" && monthOf(row.sale.sale_date) === m),
  });
  const sums = (m: string) => {
    const part = inMonth(m);
    const w = sumUsd(part.wholesale.map(wholesaleUsd));
    const walk = sumUsd(part.walkIn.map((row) => row.usd_equivalent));
    const online = sumUsd(part.online.map((row) => row.usd_equivalent));
    return { wholesale: w, walk_in: walk, online, total: sumUsd([w, walk, online]) };
  };
  const now = sums(month);
  const before = sums(previousMonth(month));

  const part = inMonth(month);
  const sales_by_week = weeksOf(month).map((week) => {
    const within = (day: string) => day >= week.start && day <= week.end;
    return {
      ...week,
      wholesale: sumUsd(part.wholesale.filter((invoice) => within(invoice.invoice_date)).map(wholesaleUsd)),
      walk_in: sumUsd(part.walkIn.filter((row) => within(phnomPenhDay(row.sale.sale_date))).map((row) => row.usd_equivalent)),
      online: sumUsd(part.online.filter((row) => within(phnomPenhDay(row.sale.sale_date))).map((row) => row.usd_equivalent)),
    };
  });
  const share = (amount: number) => (now.total > 0 ? Math.round((amount / now.total) * 100) : 0);

  const summary = invoiceSummary(rows, scopeBranch, rate, today);
  const attention = invoicesIn(rows, scopeBranch)
    .filter((invoice) => {
      if (!isOpen(invoice, today)) return false;
      const away = daysBetween(today, invoice.due_date);
      return shownStatus(invoice, today) === "OVERDUE" || (away >= 0 && away <= 7);
    })
    .sort((a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : a.invoice_number < b.invoice_number ? -1 : 1))
    .map((invoice) => ({ invoice, days_overdue: daysOverdue(invoice, today), usd_balance: usdOf(invoice, invoice.balance_due, rate) }));

  const byCustomer = new Map<string, { amount: number; count: number }>();
  for (const invoice of part.wholesale) {
    const entry = byCustomer.get(invoice.customer_id) ?? { amount: 0, count: 0 };
    byCustomer.set(invoice.customer_id, { amount: entry.amount + Math.round(wholesaleUsd(invoice) * 100), count: entry.count + 1 });
  }
  const top_customers = [...byCustomer.entries()]
    .map(([customer_id, entry]) => ({ customer_id, customer_name: customerName(customer_id), invoiced_amount: entry.amount / 100, invoice_count: entry.count }))
    .sort((a, b) => b.invoiced_amount - a.invoiced_amount || (a.customer_name < b.customer_name ? -1 : 1))
    .slice(0, 5);

  return {
    month,
    total_sales: now.total,
    total_sales_change_percent: changeOf(now.total, before.total),
    wholesale_invoiced: now.wholesale,
    wholesale_invoiced_change_percent: changeOf(now.wholesale, before.wholesale),
    walk_in_sales: now.walk_in,
    walk_in_sales_change_percent: changeOf(now.walk_in, before.walk_in),
    online_sales: now.online,
    outstanding: { amount: summary.outstanding.amount, open_count: summary.outstanding.count, overdue_amount: summary.overdue.amount },
    sales_by_week,
    sales_by_source: [
      { source: "wholesale", amount: now.wholesale, share: share(now.wholesale) },
      { source: "walk_in", amount: now.walk_in, share: share(now.walk_in) },
      { source: "online", amount: now.online, share: share(now.online) },
    ],
    invoices_needing_attention: attention,
    top_customers,
  };
}
