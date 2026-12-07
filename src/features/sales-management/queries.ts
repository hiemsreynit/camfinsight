import { byText } from "@/features/item-management/queries";
import { paginate, type Page } from "@/lib/page-size";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import { findUser, type BusinessRows } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import type { Customer } from "@/lib/types/customers";
import type { Invoice, InvoiceStatus } from "@/lib/types/invoices";
import type { Payment } from "@/lib/types/payments";
import type { PaymentMethod } from "@/lib/types/sales";
import { messages } from "./content";
import { customerTotals, invoicesIn, paymentUsd, paymentsIn, usdOf, type CustomerTotals } from "./figures";
import { isOpen, shownStatus, TODAY } from "./rules";
import type { SalesRows } from "./sales-rows";

type Params = { get(name: string): string | null };

/** Sales Management lists 20 to a page */
export const SALES_PAGE_SIZE = 20;
const pageOf = <T>(rows: T[], view: { page: string | null; page_size: string | null }): Page<T> => paginate(rows, view.page, view.page_size, SALES_PAGE_SIZE);

export const customerDisplayName = (customer: Pick<Customer, "customer_name" | "anonymized_at">) => (customer.anonymized_at ? messages.deletedCustomer : customer.customer_name);

type Order = "asc" | "desc";
const orderFrom = (value: string | null, fallback: Order): Order => (value === "asc" || value === "desc" ? value : fallback);

export const CUSTOMER_STATUSES = ["active", "inactive", "all"] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];
export const CUSTOMER_BALANCES = ["any", "has", "overdue"] as const;
export type CustomerBalance = (typeof CUSTOMER_BALANCES)[number];
export const CUSTOMER_SORTS = ["customer_name", "open_balance", "invoice_count"] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export type CustomerView = {
  q: string;
  status: CustomerStatus;
  balance: CustomerBalance;
  sort: CustomerSort;
  order: Order;
  page: string | null;
  page_size: string | null;
};

export function customerView(params: Params): CustomerView {
  return {
    q: params.get("q") ?? "",
    status: CUSTOMER_STATUSES.find((v) => v === params.get("status")) ?? "active",
    balance: CUSTOMER_BALANCES.find((v) => v === params.get("balance")) ?? "any",
    sort: CUSTOMER_SORTS.find((v) => v === params.get("sort")) ?? "customer_name",
    order: orderFrom(params.get("order"), "asc"),
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type CustomerListRow = { customer: Customer; totals: CustomerTotals };

export function queryCustomers(rows: SalesRows, view: CustomerView, scopeBranch: string | null, rate: number, today: string = TODAY): Page<CustomerListRow> {
  const needle = view.q.trim().toLowerCase();
  const listed: CustomerListRow[] = rows.customers
    .filter((customer) => view.status === "all" || customer.is_active === (view.status === "active"))
    .filter(
      (customer) =>
        needle === "" ||
        customer.customer_name.toLowerCase().includes(needle) ||
        (customer.phone_number ?? "").toLowerCase().includes(needle) ||
        (customer.email ?? "").toLowerCase().includes(needle),
    )
    .map((customer) => ({ customer, totals: customerTotals(rows, customer.customer_id, scopeBranch, rate, today) }))
    .filter((row) => (view.balance === "has" ? row.totals.open_balance > 0 : view.balance === "overdue" ? row.totals.overdue_amount > 0 : true));
  const sign = view.order === "asc" ? 1 : -1;
  const byName = (a: CustomerListRow, b: CustomerListRow) => byText(customerDisplayName(a.customer), customerDisplayName(b.customer));
  listed.sort((a, b) => {
    if (view.sort === "customer_name") return sign * byName(a, b);
    const diff = view.sort === "open_balance" ? a.totals.open_balance - b.totals.open_balance : a.totals.invoice_count - b.totals.invoice_count;
    return sign * diff || byName(a, b);
  });
  return pageOf(listed, view);
}

export const hasCustomers = (rows: SalesRows) => rows.customers.length > 0;

export type DetailView = { tab: "invoices" | "payments" | "activity"; page: string | null; page_size: string | null };

export function detailView(params: Params): DetailView {
  const tabParam = params.get("tab");
  const tab = tabParam === "payments" ? "payments" : tabParam === "activity" ? "activity" : "invoices";
  return { tab, page: params.get("page"), page_size: params.get("page_size") };
}

export type InvoiceListRow = {
  invoice: Invoice;
  shown: InvoiceStatus;
  customer_name: string;
  branch_name: string;
  usd_total: number;
  usd_balance: number;
};

const decorate = (rows: SalesRows, branches: Branch[], rate: number, today: string) => (invoice: Invoice): InvoiceListRow => {
  const customer = rows.customers.find((row) => row.customer_id === invoice.customer_id);
  return {
    invoice,
    shown: shownStatus(invoice, today),
    customer_name: customer ? customerDisplayName(customer) : "",
    branch_name: branches.find((branch) => branch.branch_id === invoice.branch_id)?.branch_name ?? invoice.branch_id,
    usd_total: usdOf(invoice, invoice.total_amount, rate),
    usd_balance: invoice.status === "CANCELLED" ? 0 : usdOf(invoice, invoice.balance_due, rate),
  };
};

export function queryCustomerInvoices(rows: SalesRows, customer_id: string, branches: Branch[], scopeBranch: string | null, view: DetailView, rate: number, today: string = TODAY): Page<InvoiceListRow> {
  const kept = invoicesIn(rows, scopeBranch)
    .filter((invoice) => invoice.customer_id === customer_id)
    .sort(newestInvoiceFirst)
    .map(decorate(rows, branches, rate, today));
  return pageOf(kept, view);
}

export const INVOICE_SORTS = ["invoice_number", "invoice_date", "due_date", "total_amount", "balance_due"] as const;
export type InvoiceSort = (typeof INVOICE_SORTS)[number];

export type InvoiceTab = "all" | Lowercase<InvoiceStatus>;
export const INVOICE_TABS: readonly InvoiceTab[] = ["all", "draft", "sent", "partially_paid", "overdue", "paid", "overpaid", "cancelled"];

export type InvoiceView = {
  status: InvoiceTab;
  q: string;
  customer: string | null;
  from: string | null;
  to: string | null;
  branch: string | null;
  sort: InvoiceSort;
  order: Order;
  page: string | null;
  page_size: string | null;
};

const isoDate = (value: string | null) => (value !== null && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

export function invoiceView(params: Params): InvoiceView {
  return {
    status: INVOICE_TABS.find((v) => v === params.get("status")) ?? "all",
    q: params.get("q") ?? "",
    customer: params.get("customer") || null,
    from: isoDate(params.get("from")),
    to: isoDate(params.get("to")),
    branch: params.get("branch") || null,
    sort: INVOICE_SORTS.find((v) => v === params.get("sort")) ?? "invoice_date",
    order: orderFrom(params.get("order"), "desc"),
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

/** Newest `invoice_date` first; the same day by `invoice_number`, later first, so the order is the same everywhere */
function newestInvoiceFirst(a: Invoice, b: Invoice): number {
  if (a.invoice_date !== b.invoice_date) return a.invoice_date < b.invoice_date ? 1 : -1;
  return a.invoice_number < b.invoice_number ? 1 : a.invoice_number > b.invoice_number ? -1 : 0;
}

export type InvoiceCounts = Record<InvoiceTab, number>;

export type InvoicePage = { page: Page<InvoiceListRow>; counts: InvoiceCounts };

export function queryInvoices(rows: SalesRows, view: InvoiceView, branches: Branch[], scopeBranch: string | null, rate: number, today: string = TODAY): InvoicePage {
  const needle = view.q.trim().toLowerCase();
  const decorated = invoicesIn(rows, scopeBranch)
    .map(decorate(rows, branches, rate, today))
    .filter(
      (row) =>
        (needle === "" || row.invoice.invoice_number.toLowerCase().includes(needle) || row.customer_name.toLowerCase().includes(needle)) &&
        (view.customer === null || row.invoice.customer_id === view.customer) &&
        (view.from === null || row.invoice.invoice_date >= view.from) &&
        (view.to === null || row.invoice.invoice_date <= view.to),
    );
  const counts: InvoiceCounts = { all: decorated.length, draft: 0, sent: 0, partially_paid: 0, overdue: 0, paid: 0, overpaid: 0, cancelled: 0 };
  for (const row of decorated) counts[row.shown.toLowerCase() as InvoiceTab] += 1;
  const tabbed = decorated.filter((row) => view.status === "all" || row.shown.toLowerCase() === view.status);

  const sign = view.order === "asc" ? 1 : -1;
  const value = (row: InvoiceListRow): string | number => {
    switch (view.sort) {
      case "invoice_number":
        return row.invoice.invoice_number.toLowerCase();
      case "invoice_date":
        return row.invoice.invoice_date;
      case "due_date":
        return row.invoice.due_date;
      case "total_amount":
        return row.usd_total;
      case "balance_due":
        return row.usd_balance;
    }
  };
  tabbed.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    return (x < y ? -sign : x > y ? sign : 0) || newestInvoiceFirst(a.invoice, b.invoice);
  });
  return { page: pageOf(tabbed, view), counts };
}

export const hasInvoices = (rows: SalesRows, scopeBranch: string | null) => invoicesIn(rows, scopeBranch).length > 0;

export function invoiceCustomers(rows: SalesRows, scopeBranch: string | null): Customer[] {
  const ids = new Set(invoicesIn(rows, scopeBranch).map((invoice) => invoice.customer_id));
  return rows.customers.filter((customer) => ids.has(customer.customer_id)).sort((a, b) => byText(customerDisplayName(a), customerDisplayName(b)));
}

export type PickableCustomer = { customer: Customer; open_balance: number };

export function pickableCustomers(rows: SalesRows, scopeBranch: string | null, rate: number, today: string = TODAY): PickableCustomer[] {
  return rows.customers
    .filter((customer) => !customer.anonymized_at)
    .sort((a, b) => byText(a.customer_name, b.customer_name))
    .map((customer) => ({ customer, open_balance: customerTotals(rows, customer.customer_id, scopeBranch, rate, today).open_balance }));
}

export const openInvoicesOf = (rows: SalesRows, customer_id: string, scopeBranch: string | null, today: string = TODAY) =>
  invoicesIn(rows, scopeBranch).filter((invoice) => invoice.customer_id === customer_id && isOpen(invoice, today));

export const PAYMENT_METHODS: readonly PaymentMethod[] = ["CASH", "KHQR", "ABA", "WING", "CARD", "OTHER"];

export type PaymentView = {
  q: string;
  from: string | null;
  to: string | null;
  method: PaymentMethod | null;
  account: string | null;
  branch: string | null;
  page: string | null;
  page_size: string | null;
};

export function paymentView(params: Params): PaymentView {
  return {
    q: params.get("q") ?? "",
    from: isoDate(params.get("from")),
    to: isoDate(params.get("to")),
    method: PAYMENT_METHODS.find((v) => v === params.get("method")) ?? null,
    account: params.get("account") || null,
    branch: params.get("branch") || null,
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type PaymentListRow = {
  payment: Payment;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  branch_name: string;
  account_name: string;
  recorded_by: string | null;
  usd: number;
};

function newestPaymentFirst(a: Payment, b: Payment): number {
  if (a.payment_date !== b.payment_date) return a.payment_date < b.payment_date ? 1 : -1;
  return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
}

/** The payments in scope as list rows, newest first, before any filter */
export function paymentRowsIn(rows: SalesRows, people: BusinessRows, branches: Branch[], scopeBranch: string | null, rate: number, accounts: FinancialAccount[] = []): PaymentListRow[] {
  return [...paymentsIn(rows, scopeBranch)]
    .reverse()
    .sort(newestPaymentFirst)
    .filter((payment) => payment.payment_type === "RECEIVED")
    .map((payment) => {
      const invoice = rows.invoices.find((row) => row.invoice_id === payment.invoice_id);
      const customer = rows.customers.find((row) => row.customer_id === payment.customer_id);
      return {
        payment,
        invoice_number: invoice?.invoice_number ?? "",
        customer_id: payment.customer_id ?? "",
        customer_name: customer ? customerDisplayName(customer) : "",
        branch_name: branches.find((branch) => branch.branch_id === payment.branch_id)?.branch_name ?? payment.branch_id,
        account_name: accounts.find((account) => account.financial_account_id === payment.financial_account_id)?.account_name ?? "",
        recorded_by: payment.created_by_user_id ? (findUser(people, payment.created_by_user_id)?.user_name ?? null) : null,
        usd: paymentUsd(payment, rate),
      };
    });
}

export function queryPayments(rows: SalesRows, view: PaymentView, people: BusinessRows, branches: Branch[], scopeBranch: string | null, rate: number, customer_id?: string, accounts: FinancialAccount[] = []): Page<PaymentListRow> {
  const needle = view.q.trim().toLowerCase();
  const kept = paymentRowsIn(rows, people, branches, scopeBranch, rate, accounts).filter(
    (row) =>
      (customer_id === undefined || row.customer_id === customer_id) &&
      (needle === "" || row.invoice_number.toLowerCase().includes(needle) || row.customer_name.toLowerCase().includes(needle) || (row.payment.reference_number ?? "").toLowerCase().includes(needle)) &&
      (view.from === null || row.payment.payment_date >= view.from) &&
      (view.to === null || row.payment.payment_date <= view.to) &&
      (view.method === null || row.payment.payment_method === view.method) &&
      (view.account === null || row.payment.financial_account_id === view.account),
  );
  return pageOf(kept, view);
}

export const hasPayments = (rows: SalesRows, scopeBranch: string | null) => paymentsIn(rows, scopeBranch).some((payment) => payment.payment_type === "RECEIVED");

/** The accounts some payment in scope went into, by name, with the currency added when two share a name: the Account filter's choices */
export function paymentAccounts(rows: SalesRows, scopeBranch: string | null, accounts: FinancialAccount[] = []): { id: string; name: string }[] {
  const ids = new Set(paymentsIn(rows, scopeBranch).map((payment) => payment.financial_account_id));
  const used = accounts.filter((account) => ids.has(account.financial_account_id));
  return used
    .map((account) => ({ id: account.financial_account_id, name: used.filter((other) => other.account_name === account.account_name).length > 1 ? `${account.account_name} ${account.currency}` : account.account_name }))
    .sort((a, b) => byText(a.name, b.name));
}
