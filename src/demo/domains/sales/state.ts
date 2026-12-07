import "server-only";

import { conflict, invalid, notFound } from "../../core/http";
import type { Ctx } from "../../core/router";
import { type DemoDb, domainState } from "../../core/store";
import { dateAgo, daysAgo, isoNow, newId, rng, round0, round2, stableId } from "../../core/util";
import { BRANCH, type DemoCustomer, type DemoItem, USER } from "../../seed/core";
import { ACCOUNT as BANK, bankingState } from "../banking/state";

/** Sales-service records of the demo: walk-in sales, invoices with their payments, and their change logs. */

export type Currency = "USD" | "KHR";
export type SaleSource = "WALK_IN" | "POS" | "SHOPIFY" | "WEBILL365" | "FILE_IMPORT";
export type PayMethod = "CASH" | "KHQR" | "ABA" | "WING" | "CARD" | "OTHER";
export type InvoiceSource = "MANUAL" | "VOICE" | "WEBILL365" | "FILE_IMPORT" | "SHOPIFY";
export type InvoiceStatus = "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERPAID" | "OVERDUE" | "CANCELLED";

export type DemoSaleLine = {
  sale_item_id: string;
  item_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  unit_cost: number;
  line_total: number;
};

export type DemoSale = {
  sale_id: string;
  sale_reference: string;
  source: SaleSource;
  sale_date: string;
  status: "COMPLETED" | "REVERSED";
  currency: Currency;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  shipping_amount: number;
  total_amount: number;
  payment_method: PayMethod;
  financial_account_id: string;
  branch_id: string;
  transaction_id: string;
  recorded_by_user_id: string | null;
  reversed_at: string | null;
  reverse_reason: string | null;
  reversed_by_user_id: string | null;
  created_at: string;
  lines: DemoSaleLine[];
};

export type DemoInvoiceLine = {
  invoice_item_id: string;
  item_id: string | null;
  item_name: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
};

export type DemoInvoice = {
  invoice_id: string;
  invoice_number: string;
  /** Only DRAFT, SENT or CANCELLED are kept; the paid and overdue states follow from the payments and the date */
  stored: "DRAFT" | "SENT" | "CANCELLED";
  source: InvoiceSource;
  invoice_date: string;
  due_date: string;
  currency: Currency;
  payment_type: "ANY_AMOUNT" | "FIXED_AMOUNT";
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  /** Overpayment given back to the customer */
  refunded: number;
  notes: string | null;
  cancel_reason: string | null;
  customer_id: string;
  branch_id: string;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  /** True while the lines' quantities are out of stock (sent and not cancelled) */
  stock_taken: boolean;
  lines: DemoInvoiceLine[];
};

export type DemoPayment = {
  payment_id: string;
  invoice_id: string;
  customer_id: string;
  branch_id: string;
  payment_date: string;
  amount: number;
  currency: Currency;
  exchange_rate: number;
  amount_applied: number;
  payment_method: PayMethod;
  reference_number: string | null;
  notes: string | null;
  status: "ACTIVE" | "REVERSED";
  reversed_at: string | null;
  reversal_reason: string | null;
  financial_account_id: string;
  transaction_id: string;
  created_by_user_id: string | null;
  created_at: string;
};

export type DemoChangeLog = {
  change_log_id: string;
  record_type: "invoices" | "customers" | "sales";
  record_id: string;
  action: string;
  previous_value: string | null;
  new_value: string | null;
  change_at: string;
  user_id: string | null;
};

export type SalesState = {
  sales: DemoSale[];
  invoices: DemoInvoice[];
  payments: DemoPayment[];
  logs: DemoChangeLog[];
  template: "classic" | "modern" | null;
};

// ---- Money and dates ----

export const rateOf = (db: DemoDb) => db.core.business.exchange_rate || 4100;
export const money = (currency: Currency, n: number) => (currency === "KHR" ? round0(n) : round2(n));
export const toUsd = (db: DemoDb, amount: number, currency: Currency) => (currency === "KHR" ? round2(amount / rateOf(db)) : amount);
/** An item's USD price in a currency (riel prices go to the nearest 100) */
export const priceIn = (db: DemoDb, usd: number, currency: Currency) => (currency === "KHR" ? Math.round((usd * rateOf(db)) / 100) * 100 : round2(usd));
export const today = () => dateAgo(0);
export const thisMonth = () => today().slice(0, 7);

export function changePercent(current: number, previous: number): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

// ---- Accounts (the banking domain's) ----

const TILLS: Record<string, { USD: string; KHR: string }> = {
  [BRANCH.phnomPenh]: { USD: BANK.tillPpUsd, KHR: BANK.tillPpKhr },
  [BRANCH.siemReap]: { USD: BANK.tillSrUsd, KHR: BANK.tillSrKhr },
  [BRANCH.kampot]: { USD: BANK.tillKpUsd, KHR: BANK.tillKpKhr },
};

/** The accounts sales pay into */
export const ACCOUNT = {
  tillUsd: (branchId: string) => (TILLS[branchId] ?? TILLS[BRANCH.phnomPenh]).USD,
  tillKhr: (branchId: string) => (TILLS[branchId] ?? TILLS[BRANCH.phnomPenh]).KHR,
  bankUsd: BANK.operating,
  bankKhr: BANK.riel,
  wallet: BANK.wallet,
} as const;

export function accountFor(branchId: string, method: PayMethod, currency: Currency): string {
  if (method === "CASH") return currency === "KHR" ? ACCOUNT.tillKhr(branchId) : ACCOUNT.tillUsd(branchId);
  if (method === "WING" || method === "KHQR") return currency === "KHR" ? ACCOUNT.bankKhr : ACCOUNT.wallet;
  return currency === "KHR" ? ACCOUNT.bankKhr : ACCOUNT.bankUsd;
}

/** An account's name, from the banking domain */
export const accountName = (db: DemoDb, id: string): string =>
  bankingState(db).accounts.find((a) => a.financial_account_id === id)?.account_name ?? "Account";

// ---- Lookups ----

export const branchName = (db: DemoDb, id: string) => db.core.branches.find((b) => b.branch_id === id)?.branch_name ?? "";
export const userName = (db: DemoDb, id: string | null) => (id ? (db.core.users.find((u) => u.user_id === id)?.user_name ?? null) : null);

export function findCustomer(db: DemoDb, id: string): DemoCustomer {
  const customer = db.core.customers.find((c) => c.customer_id === id);
  if (!customer) throw notFound("Customer");
  return customer;
}

export function findItem(db: DemoDb, id: string): DemoItem {
  const item = db.core.items.find((i) => i.item_id === id);
  if (!item) throw invalid("An item on this record no longer exists.", { item_id: "Choose an item from the list." });
  return item;
}

/** A branch the user may record for: their own for a manager, any active one for the owner */
export function usableBranch(ctx: Ctx, branchId: string | undefined | null): string {
  if (!branchId) throw invalid("Choose a branch.", { branch_id: "Choose a branch." });
  const branch = ctx.db.core.branches.find((b) => b.branch_id === branchId);
  if (!branch) throw invalid("That branch doesn't exist.", { branch_id: "Choose a branch." });
  if (ctx.user.role_name === "BRANCH_MANAGER" && ctx.user.branch_id !== branchId) {
    throw invalid("You can only record for your own branch.", { branch_id: "Choose your branch." });
  }
  if (!branch.is_active) throw invalid(`${branch.branch_name} is inactive.`, { branch_id: "Choose an active branch." });
  return branchId;
}

/** Takes quantities out of a branch's stock, refusing when it doesn't have them all */
export function takeStock(db: DemoDb, branchId: string, lines: { item_id: string | null; quantity: number }[]) {
  const wanted = new Map<string, number>();
  for (const line of lines) if (line.item_id) wanted.set(line.item_id, (wanted.get(line.item_id) ?? 0) + line.quantity);
  for (const [itemId, quantity] of wanted) {
    const item = findItem(db, itemId);
    const available = item.stock[branchId] ?? 0;
    if (quantity > available) {
      throw conflict("INSUFFICIENT_STOCK", `Not enough ${item.item_name} at ${branchName(db, branchId)}: ${available} left, ${quantity} needed.`);
    }
  }
  for (const [itemId, quantity] of wanted) {
    const item = findItem(db, itemId);
    item.stock[branchId] = (item.stock[branchId] ?? 0) - quantity;
    item.updated_at = isoNow();
  }
}

export function returnStock(db: DemoDb, branchId: string, lines: { item_id: string | null; quantity: number }[]) {
  for (const line of lines) {
    if (!line.item_id) continue;
    const item = db.core.items.find((i) => i.item_id === line.item_id);
    if (!item) continue;
    item.stock[branchId] = (item.stock[branchId] ?? 0) + line.quantity;
    item.updated_at = isoNow();
  }
}

export function log(state: SalesState, entry: Omit<DemoChangeLog, "change_log_id" | "change_at"> & { change_at?: string }) {
  state.logs.push({ ...entry, change_log_id: newId(), change_at: entry.change_at ?? isoNow() });
}

// ---- Invoice figures ----

export const paidOf = (state: SalesState, invoice: DemoInvoice) =>
  money(
    invoice.currency,
    state.payments.filter((p) => p.invoice_id === invoice.invoice_id && p.status === "ACTIVE").reduce((sum, p) => sum + p.amount_applied, 0) - invoice.refunded,
  );

export function statusOf(state: SalesState, invoice: DemoInvoice, day = today()): InvoiceStatus {
  if (invoice.stored !== "SENT") return invoice.stored;
  const paid = paidOf(state, invoice);
  if (paid > invoice.total_amount) return "OVERPAID";
  if (paid === invoice.total_amount && paid > 0) return "PAID";
  if (invoice.due_date < day) return "OVERDUE";
  return paid > 0 ? "PARTIALLY_PAID" : "SENT";
}

export function totals(currency: Currency, lines: { line_total: number }[], discount = 0, tax = 0) {
  const subtotal = money(currency, lines.reduce((sum, l) => sum + l.line_total, 0));
  return { subtotal, discount_amount: money(currency, discount), tax_amount: money(currency, tax), total_amount: money(currency, subtotal - discount + tax) };
}

// ---- Seed ----

const SALE_BRANCHES = [BRANCH.phnomPenh, BRANCH.phnomPenh, BRANCH.phnomPenh, BRANCH.siemReap, BRANCH.siemReap, BRANCH.kampot, BRANCH.kampot];
const MANAGER_OF: Record<string, string> = { [BRANCH.kampot]: USER.kampot, [BRANCH.siemReap]: USER.siemReap };

function seedSales(db: DemoDb): DemoSale[] {
  const r = rng("sales");
  const items = db.core.items.filter((i) => i.is_active);
  const out: DemoSale[] = [];
  for (let i = 0; i < 42; i++) {
    const day = Math.floor((i * 90) / 42) + r.int(0, 1);
    const branchId = r.pick(SALE_BRANCHES);
    const source: SaleSource = i % 11 === 3 ? "SHOPIFY" : i % 5 === 1 ? "POS" : "WALK_IN";
    const currency: Currency = source === "WALK_IN" && r.chance(0.22) ? "KHR" : "USD";
    const method: PayMethod = source === "SHOPIFY" ? "CARD" : r.pick(["CASH", "CASH", "CASH", "KHQR", "KHQR", "ABA", "WING"] as const);
    const used = new Set<string>();
    const lines: DemoSaleLine[] = [];
    for (let n = r.int(1, 4); n > 0; n--) {
      const item = r.pick(items);
      if (used.has(item.item_id)) continue;
      used.add(item.item_id);
      const quantity = r.int(1, item.selling_price < 1.5 ? 12 : 4);
      const unit_price = priceIn(db, item.selling_price, currency);
      lines.push({ sale_item_id: stableId(`sale-line:${i}:${item.item_id}`), item_id: item.item_id, item_name: item.item_name, quantity, unit_price, unit_cost: item.cost_price, line_total: money(currency, quantity * unit_price) });
    }
    const subtotal = money(currency, lines.reduce((s, l) => s + l.line_total, 0));
    const discount = r.chance(0.12) ? money(currency, subtotal * 0.05) : 0;
    const shipping = source === "SHOPIFY" ? 1.5 : 0;
    const at = daysAgo(day, r.int(7, 20), r.int(0, 59));
    const reversed = i === 9 || i === 27;
    const system = source !== "WALK_IN";
    out.push({
      sale_id: stableId(`sale:${i}`),
      sale_reference: source === "SHOPIFY" ? `#SH${1040 + i}` : `SL-${String(1200 + 42 - i).padStart(5, "0")}`,
      source,
      sale_date: at,
      status: reversed ? "REVERSED" : "COMPLETED",
      currency,
      subtotal,
      discount_amount: discount,
      tax_amount: 0,
      shipping_amount: shipping,
      total_amount: money(currency, subtotal - discount + shipping),
      payment_method: method,
      financial_account_id: accountFor(branchId, method, currency),
      branch_id: branchId,
      transaction_id: stableId(`sale-transaction:${i}`),
      recorded_by_user_id: system ? null : (MANAGER_OF[branchId] ?? USER.owner),
      reversed_at: reversed ? daysAgo(Math.max(0, day - 1), 18) : null,
      reverse_reason: reversed ? (i === 9 ? "Customer returned the goods" : "Entered twice by mistake") : null,
      reversed_by_user_id: reversed ? USER.owner : null,
      created_at: at,
      lines,
    });
  }
  return out;
}

const branchOfCustomer = (c: DemoCustomer) => {
  const where = `${c.address ?? ""}`;
  if (where.includes("Siem Reap")) return BRANCH.siemReap;
  if (where.includes("Kampot")) return BRANCH.kampot;
  return BRANCH.phnomPenh;
};

type InvoicePlan = { kind: "DRAFT" | "SENT" | "CANCELLED"; ago: number; terms: number; paid: number; reversed?: boolean };

// paid: share of the total received (above 1 = overpaid)
const PLANS: InvoicePlan[] = [
  { kind: "SENT", ago: 88, terms: 30, paid: 1 },
  { kind: "SENT", ago: 84, terms: 14, paid: 1, reversed: true },
  { kind: "CANCELLED", ago: 80, terms: 30, paid: 0 },
  { kind: "SENT", ago: 76, terms: 30, paid: 0 },
  { kind: "SENT", ago: 70, terms: 30, paid: 1 },
  { kind: "SENT", ago: 64, terms: 14, paid: 1 },
  { kind: "SENT", ago: 60, terms: 30, paid: 0.4 },
  { kind: "SENT", ago: 55, terms: 30, paid: 1.04 },
  { kind: "SENT", ago: 50, terms: 30, paid: 1 },
  { kind: "SENT", ago: 46, terms: 14, paid: 0 },
  { kind: "SENT", ago: 41, terms: 30, paid: 1 },
  { kind: "SENT", ago: 38, terms: 30, paid: 0.5 },
  { kind: "CANCELLED", ago: 33, terms: 14, paid: 0 },
  { kind: "SENT", ago: 30, terms: 14, paid: 1 },
  { kind: "SENT", ago: 26, terms: 30, paid: 0.3 },
  { kind: "SENT", ago: 21, terms: 30, paid: 0 },
  { kind: "SENT", ago: 18, terms: 14, paid: 1 },
  { kind: "SENT", ago: 14, terms: 30, paid: 0.5 },
  { kind: "SENT", ago: 11, terms: 30, paid: 0 },
  { kind: "SENT", ago: 8, terms: 14, paid: 0 },
  { kind: "SENT", ago: 6, terms: 7, paid: 0 },
  { kind: "SENT", ago: 4, terms: 30, paid: 0.25 },
  { kind: "DRAFT", ago: 3, terms: 30, paid: 0 },
  { kind: "DRAFT", ago: 1, terms: 14, paid: 0 },
  { kind: "DRAFT", ago: 0, terms: 30, paid: 0 },
];

function seedInvoices(db: DemoDb): Pick<SalesState, "invoices" | "payments" | "logs"> {
  const r = rng("invoices");
  const items = db.core.items.filter((i) => i.is_active);
  const customers = db.core.customers.filter((c) => c.is_active);
  const withEmail = customers.filter((c) => c.email);
  const invoices: DemoInvoice[] = [];
  const payments: DemoPayment[] = [];
  const logs: DemoChangeLog[] = [];
  const addLog = (record_id: string, action: string, change_at: string, user_id: string | null, new_value: unknown = null) =>
    logs.push({ change_log_id: stableId(`log:${record_id}:${action}:${change_at}`), record_type: "invoices", record_id, action, previous_value: null, new_value: new_value === null ? null : JSON.stringify(new_value), change_at, user_id });

  PLANS.forEach((plan, index) => {
    const customer = plan.kind === "DRAFT" ? withEmail[(index * 5) % withEmail.length] : customers[(index * 7) % customers.length];
    const branchId = branchOfCustomer(customer);
    const currency: Currency = index === 5 || index === 17 ? "KHR" : "USD";
    const id = stableId(`invoice:${index}`);
    const lines: DemoInvoiceLine[] = [];
    const used = new Set<string>();
    for (let n = r.int(2, 4); n > 0; n--) {
      const item = r.pick(items);
      if (used.has(item.item_id)) continue;
      // A draft only asks for what the branch has, so it can be sent in the demo
      const stock = item.stock[branchId] ?? 0;
      let quantity = r.pick([6, 10, 12, 20, 24, 36, 48]);
      if (plan.kind === "DRAFT") quantity = Math.min(quantity, Math.floor(stock / 2));
      if (quantity <= 0) continue;
      used.add(item.item_id);
      const unit_price = priceIn(db, item.selling_price * 0.95, currency);
      lines.push({ invoice_item_id: stableId(`invoice-line:${index}:${item.item_id}`), item_id: item.item_id, item_name: item.item_name, description: item.item_name, quantity, unit_price, line_total: money(currency, quantity * unit_price) });
    }
    if (lines.length === 0 || r.chance(0.2)) {
      const fee = priceIn(db, 5, currency);
      lines.push({ invoice_item_id: stableId(`invoice-line:${index}:delivery`), item_id: null, item_name: null, description: "Delivery to customer", quantity: 1, unit_price: fee, line_total: fee });
    }
    const subtotalRaw = lines.reduce((s, l) => s + l.line_total, 0);
    const discount = index % 6 === 2 ? money(currency, subtotalRaw * 0.05) : 0;
    const figures = totals(currency, lines, discount, 0);
    const invoiceDate = dateAgo(plan.ago);
    const createdAt = daysAgo(plan.ago, 9, 15);
    const sentAt = plan.kind === "DRAFT" ? null : daysAgo(plan.ago, 9, 40);
    const creator = MANAGER_OF[branchId] ?? USER.owner;
    const invoice: DemoInvoice = {
      invoice_id: id,
      invoice_number: `INV-${String(index + 1).padStart(4, "0")}`,
      stored: plan.kind,
      source: index === 15 ? "VOICE" : index === 20 ? "WEBILL365" : "MANUAL",
      invoice_date: invoiceDate,
      due_date: dateAgo(plan.ago - plan.terms),
      currency,
      payment_type: "ANY_AMOUNT",
      ...figures,
      refunded: 0,
      notes: index % 4 === 0 ? "Thank you for your business. Payment by bank transfer or KHQR." : null,
      cancel_reason: plan.kind === "CANCELLED" ? (index === 2 ? "Customer cancelled the order" : "Duplicate of another invoice") : null,
      customer_id: customer.customer_id,
      branch_id: branchId,
      created_by_user_id: creator,
      created_at: createdAt,
      updated_at: sentAt ?? createdAt,
      sent_at: sentAt,
      stock_taken: plan.kind === "SENT",
      lines,
    };
    invoices.push(invoice);
    addLog(id, "CREATED", createdAt, creator, { invoice_number: invoice.invoice_number, total_amount: invoice.total_amount });
    if (sentAt) addLog(id, "SENT", sentAt, creator, { channels: ["EMAIL"] });
    if (plan.kind === "CANCELLED") addLog(id, "CANCELLED", daysAgo(plan.ago - 2, 14), USER.owner, { reason: invoice.cancel_reason });

    if (plan.paid > 0) {
      const target = money(currency, invoice.total_amount * plan.paid);
      const parts = plan.paid === 1 && index % 3 === 0 ? [money(currency, target * 0.5), 0] : [target];
      if (parts.length === 2) parts[1] = money(currency, target - parts[0]);
      const firstAge = Math.max(0, plan.ago - r.int(2, Math.max(2, Math.min(plan.ago, plan.terms + 5))));
      parts.forEach((amount, p) => {
        const payAge = Math.max(0, firstAge - p * 6);
        const method = r.pick(["ABA", "KHQR", "CASH", "ABA", "WING"] as const);
        const paymentId = stableId(`invoice-payment:${index}:${p}`);
        payments.push({
          payment_id: paymentId,
          invoice_id: id,
          customer_id: customer.customer_id,
          branch_id: branchId,
          payment_date: dateAgo(payAge),
          amount,
          currency,
          exchange_rate: rateOf(db),
          amount_applied: amount,
          payment_method: method,
          reference_number: method === "CASH" ? null : `${method}-${String(780000 + index * 97 + p * 13)}`,
          notes: null,
          status: "ACTIVE",
          reversed_at: null,
          reversal_reason: null,
          financial_account_id: accountFor(branchId, method, currency),
          transaction_id: stableId(`invoice-payment-transaction:${index}:${p}`),
          created_by_user_id: creator,
          created_at: daysAgo(payAge, 15, 5 + p),
        });
        addLog(id, "PAYMENT_RECORDED", daysAgo(payAge, 15, 5 + p), creator, { amount, currency, payment_method: method });
      });
    }
    if (plan.reversed) {
      const payAge = plan.ago - 3;
      payments.push({
        payment_id: stableId(`invoice-payment:${index}:reversed`),
        invoice_id: id,
        customer_id: customer.customer_id,
        branch_id: branchId,
        payment_date: dateAgo(payAge),
        amount: invoice.total_amount,
        currency,
        exchange_rate: rateOf(db),
        amount_applied: invoice.total_amount,
        payment_method: "CASH",
        reference_number: null,
        notes: "Recorded on the wrong invoice",
        status: "REVERSED",
        reversed_at: daysAgo(payAge - 1, 11),
        reversal_reason: "Recorded on the wrong invoice",
        financial_account_id: accountFor(branchId, "CASH", currency),
        transaction_id: stableId(`invoice-payment-transaction:${index}:reversed`),
        created_by_user_id: creator,
        created_at: daysAgo(payAge, 16),
      });
      addLog(id, "PAYMENT_RECORDED", daysAgo(payAge, 16), creator, { amount: invoice.total_amount, currency, payment_method: "CASH" });
      addLog(id, "PAYMENT_REVERSED", daysAgo(payAge - 1, 11), USER.owner, { reason: "Recorded on the wrong invoice" });
    }
    if (plan.kind === "SENT" && plan.paid < 1 && plan.ago - plan.terms > 3) {
      addLog(id, "REMINDER", daysAgo(Math.max(0, plan.ago - plan.terms - 3), 10), creator);
    }
  });
  return { invoices, payments, logs };
}

export const salesState = (db: DemoDb): SalesState =>
  domainState<SalesState>(db, "sales", (d) => ({ sales: seedSales(d), ...seedInvoices(d), template: "classic" }));
