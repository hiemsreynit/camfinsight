import type { ItemRows } from "@/features/item-management/item-rows";
import { otherCurrencyTotal, round3 } from "@/features/item-management/rules";
import { formatDate, phnomPenhDay } from "@/lib/format";
import type { Currency } from "@/lib/types/financial-accounts";
import type { Customer } from "@/lib/types/customers";
import type { Invoice, InvoiceItem, InvoiceStatus } from "@/lib/types/invoices";
import type { SalesRows } from "./sales-rows";
import { fill, messages } from "./content";

export { khrUnitPrice, lineTotal, normalize, otherCurrencyTotal, parseMoney, parseQuantity, round2, round3, usdEquivalent } from "@/features/item-management/rules";

export const LIMITS = {
  customerName: 100, // customers.customer_name
  phoneNumber: 20, // customers.phone_number
  email: 50, // customers.email
  invoiceNumber: 50, // invoices.invoice_number
  referenceNumber: 50, // payments.reference_number
} as const;

export const TODAY = phnomPenhDay(new Date().toISOString());

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** `October` for `2026-10-31` or `2026-10` (the month's name, whole) */
export const monthName = (value: string) => MONTH_NAMES[Number(value.slice(5, 7)) - 1];

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** `Oct` for `2026-10-31` or `2026-10` */
export const monthShort = (value: string) => MONTH_SHORT[Number(value.slice(5, 7)) - 1];

/** `yyyy-MM` of a date or timestamp in Phnom Penh */
export const monthOf = (value: string) => (value.length === 10 ? value : phnomPenhDay(value)).slice(0, 7);

export const OPEN_STATUSES: readonly InvoiceStatus[] = ["SENT", "PARTIALLY_PAID", "OVERDUE"];

export function shownStatus(invoice: Pick<Invoice, "status" | "due_date">, today: string = TODAY): InvoiceStatus {
  if (invoice.status === "OVERDUE") return "OVERDUE";
  if ((invoice.status === "SENT" || invoice.status === "PARTIALLY_PAID") && invoice.due_date < today) return "OVERDUE";
  return invoice.status;
}

export const isOpen = (invoice: Pick<Invoice, "status" | "due_date">, today: string = TODAY) => OPEN_STATUSES.includes(shownStatus(invoice, today));

/** The whole days an invoice is past its due date; 0 when it isn't */
export const daysOverdue = (invoice: Pick<Invoice, "due_date">, today: string = TODAY) => Math.max(0, daysBetween(invoice.due_date, today));

/** The characters a phone number may have (API): digits, spaces, `+`, `-`, `(`, `)` */
const PHONE_CHARS = /^[0-9 +\-()]+$/;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const tooLong = (max: number) => fill(messages.tooLong, { max });

export function customerNameError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return messages.customerNameRequired;
  return text.length > LIMITS.customerName ? tooLong(LIMITS.customerName) : undefined;
}

export function phoneError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return undefined;
  if (!PHONE_CHARS.test(text) || !/\d/.test(text)) return messages.phoneInvalid;
  return text.length > LIMITS.phoneNumber ? tooLong(LIMITS.phoneNumber) : undefined;
}

export function emailError(value: string): string | undefined {
  const text = value.trim();
  if (text === "") return undefined;
  if (text.length > LIMITS.email) return tooLong(LIMITS.email);
  return EMAIL_FORMAT.test(text) ? undefined : messages.emailInvalid;
}

/** Q10: a phone is compared with its spaces, dashes and brackets removed */
export const normalizePhone = (value: string) => value.replace(/[\s\-()]/g, "");

/** Q10: an email is compared trimmed and ignoring letter case */
export const normalizeEmail = (value: string) => value.trim().toLowerCase();

export const convertAmount = (amount: number, from: Currency, rate: number) => otherCurrencyTotal(amount, from, rate).amount;

export function stockLeftAfter(items: ItemRows, branch_id: string, lines: { item_id: string; quantity: number }[], item_id: string): number {
  const stock = items.item_stocks.find((row) => row.item_id === item_id && row.branch_id === branch_id)?.quantity ?? 0;
  return round3(stock - lines.filter((line) => line.item_id === item_id).reduce((sum, line) => sum + line.quantity, 0));
}

/** A calendar date (`2026-11-14`) as the screens show it: `14 Nov 2026`, through the shared formatter */
export const dayOf = (date: string) => formatDate(`${date}T12:00:00+07:00`);

export const withoutRows = (): SalesRows => ({ customers: [], invoices: [], invoice_items: [], payments: [], change_logs: [] });

export type CustomerMatch = { customer: Customer; matched_on: "phone" | "email" };

export function duplicateOf(customers: Customer[], values: { phone_number: string; email: string }, exceptId?: string): CustomerMatch | null {
  const phone = normalizePhone(values.phone_number.trim());
  const email = normalizeEmail(values.email);
  const others = customers.filter((customer) => customer.customer_id !== exceptId && !customer.anonymized_at);
  if (phone !== "") {
    const found = others.find((customer) => customer.phone_number != null && normalizePhone(customer.phone_number) === phone);
    if (found) return { customer: found, matched_on: "phone" };
  }
  if (email !== "") {
    const found = others.find((customer) => customer.email != null && normalizeEmail(customer.email) === email);
    if (found) return { customer: found, matched_on: "email" };
  }
  return null;
}

export const hasInvoices = (invoices: Invoice[], customer_id: string) => invoices.some((invoice) => invoice.customer_id === customer_id);

export function isNumberTaken(invoices: Invoice[], number: string, exceptInvoiceId?: string): boolean {
  const wanted = number.trim();
  return wanted !== "" && invoices.some((invoice) => invoice.invoice_id !== exceptInvoiceId && invoice.invoice_number === wanted);
}

/** One line over the stock: the item, and what the branch has left */
export type ShortLine = { item_id: string; item_name: string; available: number };

export function shortLines(items: ItemRows, branch_id: string, lines: Pick<InvoiceItem, "item_id" | "quantity">[]): ShortLine[] {
  const wanted = new Map<string, number>();
  for (const line of lines) if (line.item_id) wanted.set(line.item_id, (wanted.get(line.item_id) ?? 0) + line.quantity);
  const short: ShortLine[] = [];
  for (const [item_id, quantity] of wanted) {
    // An item not read yet (the item list loads with its stock) is not "out of stock": it is unknown
    const item = items.items.find((row) => row.item_id === item_id);
    if (!item) continue;
    const available = items.item_stocks.find((stock) => stock.item_id === item_id && stock.branch_id === branch_id)?.quantity ?? 0;
    if (quantity > available) short.push({ item_id, item_name: item.item_name, available });
  }
  return short;
}

export type SendCheck = {
  numberUnique: boolean;
  short: ShortLine[];
  hasEmail: boolean;
  customerActive: boolean;
  otherOverdue: Invoice | null;
  /** Whether Send invoice is enabled: every blocking check passes */
  ready: boolean;
};

export function sendCheck(sales: SalesRows, items: ItemRows, invoice_id: string, scopeBranch: string | null = null, today: string = TODAY): SendCheck | null {
  const invoice = sales.invoices.find((row) => row.invoice_id === invoice_id);
  if (!invoice) return null;
  const customer = sales.customers.find((row) => row.customer_id === invoice.customer_id);
  const lines = sales.invoice_items.filter((line) => line.invoice_id === invoice_id);
  const numberUnique = !isNumberTaken(sales.invoices, invoice.invoice_number, invoice_id);
  const short = shortLines(items, invoice.branch_id, lines);
  const hasEmail = Boolean(customer?.email && customer.email.trim() !== "");
  const customerActive = customer?.is_active ?? false;
  const otherOverdue = overdueInvoiceOf(scopeBranch === null ? sales.invoices : sales.invoices.filter((row) => row.branch_id === scopeBranch), invoice.customer_id, invoice_id, today);
  return { numberUnique, short, hasEmail, customerActive, otherOverdue, ready: numberUnique && short.length === 0 && hasEmail && customerActive };
}

export function overdueInvoiceOf(invoices: Invoice[], customer_id: string, exceptInvoiceId: string | null, today: string = TODAY): Invoice | null {
  const overdue = invoices.filter((invoice) => invoice.customer_id === customer_id && invoice.invoice_id !== exceptInvoiceId && isOpen(invoice, today) && shownStatus(invoice, today) === "OVERDUE");
  return overdue.sort((a, b) => daysOverdue(b, today) - daysOverdue(a, today) || (a.invoice_number < b.invoice_number ? -1 : 1))[0] ?? null;
}
