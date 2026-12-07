import "server-only";

import { samplePdf } from "../../core/files";
import { conflict, forbidden, invalid, notFound, paginate, sortRows } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { ageInDays, isoNow, newId } from "../../core/util";
import {
  type Currency,
  type DemoInvoice,
  type DemoInvoiceLine,
  type DemoPayment,
  type InvoiceSource,
  type PayMethod,
  type SalesState,
  accountName,
  branchName,
  findCustomer,
  findItem,
  log,
  money,
  paidOf,
  rateOf,
  returnStock,
  salesState,
  statusOf,
  takeStock,
  thisMonth,
  toUsd,
  today,
  totals,
  usableBranch,
  userName,
} from "./state";

const CURRENCIES: Currency[] = ["USD", "KHR"];
const METHODS: PayMethod[] = ["CASH", "KHQR", "ABA", "WING", "CARD", "OTHER"];
const SOURCES: InvoiceSource[] = ["MANUAL", "VOICE", "WEBILL365", "FILE_IMPORT", "SHOPIFY"];
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** An invoice the user may see (a manager: only their branch's) */
export function visibleInvoice(ctx: Ctx, id: string): DemoInvoice {
  const invoice = salesState(ctx.db).invoices.find((i) => i.invoice_id === id);
  if (!invoice || (ctx.user.role_name === "BRANCH_MANAGER" && invoice.branch_id !== ctx.user.branch_id)) throw notFound("Invoice");
  return invoice;
}

export function invoiceRow(db: DemoDb, state: SalesState, invoice: DemoInvoice) {
  const customer = db.core.customers.find((c) => c.customer_id === invoice.customer_id);
  const paid = paidOf(state, invoice);
  return {
    invoice_id: invoice.invoice_id,
    invoice_number: invoice.invoice_number,
    customer_id: invoice.customer_id,
    customer_name: customer?.customer_name ?? "",
    invoice_date: invoice.invoice_date,
    due_date: invoice.due_date,
    total_amount: invoice.total_amount,
    amount_paid: paid,
    balance_due: money(invoice.currency, invoice.total_amount - paid),
    currency: invoice.currency,
    status: statusOf(state, invoice),
    source: invoice.source,
    branch_id: invoice.branch_id,
    branch_name: branchName(db, invoice.branch_id),
  };
}

export function invoiceDetail(db: DemoDb, invoice: DemoInvoice) {
  const state = salesState(db);
  const row = invoiceRow(db, state, invoice);
  const customer = db.core.customers.find((c) => c.customer_id === invoice.customer_id);
  const day = today();
  const dueIn = -ageInDays(invoice.due_date);
  const open = row.status !== "DRAFT" && row.status !== "CANCELLED" && row.balance_due > 0;
  const alerts: { code: string; message: string }[] = [];
  if (customer && !customer.is_active) alerts.push({ code: "CUSTOMER_INACTIVE", message: "This customer is inactive." });
  if (row.status === "OVERDUE") alerts.push({ code: "OVERDUE", message: `Overdue by ${Math.max(1, -dueIn)} days.` });
  const sent = invoice.stored !== "DRAFT";
  return {
    invoice_id: invoice.invoice_id,
    invoice_number: invoice.invoice_number,
    status: row.status,
    source: invoice.source,
    invoice_date: invoice.invoice_date,
    due_date: invoice.due_date,
    currency: invoice.currency,
    payment_type: invoice.payment_type,
    subtotal: invoice.subtotal,
    discount_amount: invoice.discount_amount,
    tax_amount: invoice.tax_amount,
    total_amount: invoice.total_amount,
    amount_paid: row.amount_paid,
    balance_due: row.balance_due,
    notes: invoice.notes,
    cancel_reason: invoice.cancel_reason,
    external_id: sent ? `WB-${invoice.invoice_number}` : null,
    external_payment_status: sent ? (row.balance_due <= 0 ? "PAID" : "UNPAID") : null,
    khqr_string: sent && open ? `00020101021229180014demo.khqr.kh${invoice.invoice_number.replace(/\W/g, "")}5303${invoice.currency === "KHR" ? "116" : "840"}5802KH6304DEMO` : null,
    deeplink_url: sent && open ? `https://pay.demo.camfinsight.app/i/${invoice.invoice_id}` : null,
    customer: {
      customer_id: invoice.customer_id,
      customer_name: customer?.customer_name ?? "",
      phone_number: customer?.phone_number ?? null,
      email: customer?.email ?? null,
      is_active: customer?.is_active ?? false,
    },
    customer_id: invoice.customer_id,
    branch_id: invoice.branch_id,
    branch_name: row.branch_name,
    created_by_user_id: invoice.created_by_user_id,
    created_by_name: userName(db, invoice.created_by_user_id) ?? "",
    created_at: invoice.created_at,
    updated_at: invoice.updated_at,
    items: invoice.lines.map((l) => ({ ...l })),
    payment_status: {
      total: invoice.total_amount,
      paid: row.amount_paid,
      balance: row.balance_due,
      due_in_days: open ? dueIn : null,
      is_overdue: row.status === "OVERDUE" || (open && invoice.due_date < day),
    },
    alerts,
  };
}

export function paymentRow(db: DemoDb, state: SalesState, p: DemoPayment) {
  const invoice = state.invoices.find((i) => i.invoice_id === p.invoice_id);
  const customer = db.core.customers.find((c) => c.customer_id === p.customer_id);
  return {
    payment_id: p.payment_id,
    invoice_id: p.invoice_id,
    invoice_number: invoice?.invoice_number ?? "",
    customer_id: p.customer_id,
    customer_name: customer?.customer_name ?? "",
    payment_date: p.payment_date,
    amount: p.amount,
    currency: p.currency,
    exchange_rate: p.exchange_rate,
    amount_applied: p.amount_applied,
    usd_equivalent: toUsd(db, p.amount, p.currency),
    payment_method: p.payment_method,
    reference_number: p.reference_number,
    notes: p.notes,
    status: p.status,
    reversed_at: p.reversed_at,
    reversal_reason: p.reversal_reason,
    financial_account_id: p.financial_account_id,
    account_name: accountName(db, p.financial_account_id),
    transaction_id: p.transaction_id,
    recorded_by_user_id: p.created_by_user_id,
    branch_id: p.branch_id,
    created_at: p.created_at,
  };
}

function nextNumber(state: SalesState): string {
  const max = state.invoices.reduce((m, i) => {
    const match = /^INV-(\d+)$/.exec(i.invoice_number);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `INV-${String(max + 1).padStart(4, "0")}`;
}

type InvoiceBody = {
  customer_id?: string;
  invoice_number?: string | null;
  invoice_date?: string;
  due_date?: string;
  branch_id?: string;
  currency?: Currency;
  items?: { item_id?: string | null; description?: string | null; quantity?: number; unit_price?: number }[];
  discount_amount?: number;
  tax_amount?: number;
  notes?: string | null;
  source?: InvoiceSource;
  payment_type?: "ANY_AMOUNT" | "FIXED_AMOUNT";
};

function readInvoice(ctx: Ctx, body: InvoiceBody, existing: DemoInvoice | null) {
  const state = salesState(ctx.db);
  if (!body || typeof body !== "object") throw invalid("The invoice is incomplete.");
  if (!body.customer_id) throw invalid("Choose a customer.", { customer_id: "Choose a customer." });
  const customer = findCustomer(ctx.db, body.customer_id);
  if (customer.anonymized_at) throw invalid("This customer was deleted.", { customer_id: "Choose another customer." });
  const branchId = usableBranch(ctx, body.branch_id);
  const currency = body.currency && CURRENCIES.includes(body.currency) ? body.currency : null;
  if (!currency) throw invalid("Choose USD or KHR.", { currency: "Choose USD or KHR." });
  if (!isDate(body.invoice_date)) throw invalid("Enter the invoice date.", { invoice_date: "Enter a date." });
  if (!isDate(body.due_date)) throw invalid("Enter the due date.", { due_date: "Enter a date." });
  if (body.due_date < body.invoice_date) throw invalid("The due date can't be before the invoice date.", { due_date: "Pick a date on or after the invoice date." });
  const raw = Array.isArray(body.items) ? body.items : [];
  if (raw.length === 0) throw invalid("Add at least one line.", { items: "Add at least one line." });
  const lines: DemoInvoiceLine[] = raw.map((line, index) => {
    const quantity = Number(line.quantity);
    const unit_price = Number(line.unit_price);
    if (!(quantity > 0)) throw invalid(`Line ${index + 1}: the quantity must be above 0.`, { [`items[${index}].quantity`]: "Enter a quantity above 0." });
    if (!(unit_price >= 0)) throw invalid(`Line ${index + 1}: the price can't be negative.`, { [`items[${index}].unit_price`]: "Enter 0 or more." });
    const item = line.item_id ? findItem(ctx.db, line.item_id) : null;
    const description = (line.description ?? "").trim() || item?.item_name || "";
    if (!description) throw invalid(`Line ${index + 1} needs an item or a description.`, { [`items[${index}].description`]: "Enter a description." });
    return {
      invoice_item_id: newId(),
      item_id: item?.item_id ?? null,
      item_name: item?.item_name ?? null,
      description,
      quantity,
      unit_price: money(currency, unit_price),
      line_total: money(currency, quantity * unit_price),
    };
  });
  const figures = totals(currency, lines, Number(body.discount_amount) || 0, Number(body.tax_amount) || 0);
  if (figures.discount_amount < 0 || figures.discount_amount > figures.subtotal) throw invalid("The discount can't be more than the subtotal.", { discount_amount: "Enter an amount up to the subtotal." });
  if (figures.tax_amount < 0) throw invalid("The tax can't be negative.", { tax_amount: "Enter 0 or more." });
  const number = (body.invoice_number ?? "").trim() || existing?.invoice_number || nextNumber(state);
  if (number.length > 30) throw invalid("The invoice number is too long.", { invoice_number: "Use 30 characters or fewer." });
  if (state.invoices.some((i) => i.invoice_number === number && i.invoice_id !== existing?.invoice_id)) {
    throw conflict("DUPLICATE_INVOICE_NUMBER", `Invoice number ${number} is already used.`);
  }
  return {
    customer_id: customer.customer_id,
    invoice_number: number,
    invoice_date: body.invoice_date,
    due_date: body.due_date,
    branch_id: branchId,
    currency,
    lines,
    ...figures,
    notes: body.notes?.trim() || null,
    source: body.source && SOURCES.includes(body.source) ? body.source : (existing?.source ?? "MANUAL"),
    payment_type: body.payment_type ?? existing?.payment_type ?? "ANY_AMOUNT",
  };
}

const reasonOf = (body: unknown) => {
  const reason = String((body as { reason?: unknown } | undefined)?.reason ?? "").trim();
  if (!reason) throw invalid("Enter a reason.", { reason: "Enter a reason." });
  if (reason.length > 255) throw invalid("Keep the reason under 255 characters.", { reason: "Use 255 characters or fewer." });
  return reason;
};

const channelsOf = (body: unknown) => {
  const channels = ((body as { channels?: unknown } | undefined)?.channels ?? []) as string[];
  if (!Array.isArray(channels) || channels.length === 0) throw invalid("Choose how to send it.", { channels: "Choose email or Telegram." });
  return channels;
};

function invoiceList(ctx: Ctx) {
  const { db, query } = ctx;
  const state = salesState(db);
  const scope = ctx.branchScope(query.get("branchId"));
  const term = (query.get("search") ?? "").trim().toLowerCase();
  const customerId = query.get("customerId");
  const from = query.get("from");
  const to = query.get("to");
  const rows = state.invoices
    .filter((i) => !scope || i.branch_id === scope)
    .map((i) => invoiceRow(db, state, i))
    .filter(
      (row) =>
        (!term || row.invoice_number.toLowerCase().includes(term) || row.customer_name.toLowerCase().includes(term)) &&
        (!customerId || row.customer_id === customerId) &&
        (!from || row.invoice_date >= from) &&
        (!to || row.invoice_date <= to),
    );
  const counts: Record<string, number> = { DRAFT: 0, SENT: 0, PARTIALLY_PAID: 0, PAID: 0, OVERPAID: 0, OVERDUE: 0, CANCELLED: 0 };
  for (const row of rows) counts[row.status] = (counts[row.status] ?? 0) + 1;
  const status = query.get("status");
  const kept = status ? rows.filter((row) => row.status === status) : rows;
  const sorted = sortRows(sortRows(kept, new URLSearchParams(), "invoice_number,desc"), query, "invoice_date,desc");
  return { invoices: paginate(sorted, query), counts_by_status: counts };
}

function invoiceSummary(ctx: Ctx) {
  const { db } = ctx;
  const state = salesState(db);
  const scope = ctx.branchScope(ctx.query.get("branchId"));
  const rate = rateOf(db);
  const day = today();
  const card = () => ({ amount: 0, amount_khr: 0, count: 0 });
  const outstanding = card();
  const overdue = { ...card(), oldest_days_overdue: 0 };
  const dueSoon = card();
  const paidThisMonth = card();
  const add = (c: { amount: number; count: number }, usd: number) => {
    c.amount = Math.round((c.amount + usd) * 100) / 100;
    c.count += 1;
  };
  for (const invoice of state.invoices) {
    if (scope && invoice.branch_id !== scope) continue;
    const row = invoiceRow(db, state, invoice);
    if (row.status === "DRAFT" || row.status === "CANCELLED" || row.balance_due <= 0) continue;
    const usd = toUsd(db, row.balance_due, invoice.currency);
    add(outstanding, usd);
    if (row.status === "OVERDUE") {
      add(overdue, usd);
      overdue.oldest_days_overdue = Math.max(overdue.oldest_days_overdue, ageInDays(invoice.due_date));
    } else if (-ageInDays(invoice.due_date) <= 7 && invoice.due_date >= day) add(dueSoon, usd);
  }
  for (const p of state.payments) {
    if (p.status !== "ACTIVE" || (scope && p.branch_id !== scope) || p.payment_date.slice(0, 7) !== thisMonth()) continue;
    add(paidThisMonth, toUsd(db, p.amount, p.currency));
  }
  for (const c of [outstanding, overdue, dueSoon, paidThisMonth]) c.amount_khr = Math.round(c.amount * rate);
  return { outstanding, overdue, due_within7_days: dueSoon, paid_this_month: paidThisMonth, exchange_rate: rate };
}

function listPayments(ctx: Ctx) {
  const { db, query } = ctx;
  const state = salesState(db);
  const scope = ctx.branchScope(query.get("branchId"));
  const term = (query.get("search") ?? "").trim().toLowerCase();
  const pick = (k: string) => query.get(k);
  const rows = state.payments
    .filter((p) => !scope || p.branch_id === scope)
    .map((p) => paymentRow(db, state, p))
    .filter(
      (row) =>
        (!term || row.invoice_number.toLowerCase().includes(term) || row.customer_name.toLowerCase().includes(term) || (row.reference_number ?? "").toLowerCase().includes(term)) &&
        (!pick("from") || row.payment_date >= pick("from")!) &&
        (!pick("to") || row.payment_date <= pick("to")!) &&
        (!pick("paymentMethod") || row.payment_method === pick("paymentMethod")) &&
        (!pick("financialAccountId") || row.financial_account_id === pick("financialAccountId")) &&
        (!pick("customerId") || row.customer_id === pick("customerId")) &&
        (!pick("invoiceId") || row.invoice_id === pick("invoiceId")) &&
        (!pick("status") || row.status === pick("status")),
    );
  return paginate(sortRows(rows, query, "payment_date,desc"), query);
}

export function registerInvoices(r: Router) {
  r.get("/sales/invoices", invoiceList);
  r.get("/sales/invoices/summary", invoiceSummary);
  r.get("/sales/invoices/next-number", ({ db }) => ({ invoice_number: nextNumber(salesState(db)) }));
  r.get("/sales/payments", listPayments);

  r.get("/sales/invoice-template", ({ db }) => ({ template: salesState(db).template }));
  r.put("/sales/invoice-template", (ctx) => {
    if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can choose the invoice look.");
    const template = ctx.body?.template;
    if (template !== "classic" && template !== "modern") throw invalid("Choose classic or modern.", { template: "Choose classic or modern." });
    salesState(ctx.db).template = template;
    return { template };
  });

  r.post("/sales/invoices", (ctx) => {
    const state = salesState(ctx.db);
    const values = readInvoice(ctx, ctx.body as InvoiceBody, null);
    const at = isoNow();
    const invoice: DemoInvoice = {
      invoice_id: newId(),
      stored: "DRAFT",
      refunded: 0,
      cancel_reason: null,
      created_by_user_id: ctx.user.user_id,
      created_at: at,
      updated_at: at,
      sent_at: null,
      stock_taken: false,
      ...values,
    };
    state.invoices.push(invoice);
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "CREATED", previous_value: null, new_value: JSON.stringify({ invoice_number: invoice.invoice_number, total_amount: invoice.total_amount }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  r.get("/sales/invoices/:id", (ctx) => invoiceDetail(ctx.db, visibleInvoice(ctx, ctx.params.id)));

  r.put("/sales/invoices/:id", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    if (invoice.stored !== "DRAFT") throw conflict("INVOICE_NOT_EDITABLE", "Only a draft invoice can be edited.");
    const before = { total_amount: invoice.total_amount, due_date: invoice.due_date };
    Object.assign(invoice, readInvoice(ctx, ctx.body as InvoiceBody, invoice), { updated_at: isoNow() });
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "UPDATED", previous_value: JSON.stringify(before), new_value: JSON.stringify({ total_amount: invoice.total_amount, due_date: invoice.due_date }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  r.delete("/sales/invoices/:id", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    if (invoice.stored !== "DRAFT") throw conflict("INVOICE_NOT_DELETABLE", "Only a draft invoice can be deleted. Cancel it instead.");
    state.invoices = state.invoices.filter((i) => i !== invoice);
    state.logs = state.logs.filter((l) => l.record_id !== invoice.invoice_id);
    return null;
  });

  r.get("/sales/invoices/:id/send-check", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const customer = ctx.db.core.customers.find((c) => c.customer_id === invoice.customer_id);
    const unique = !state.invoices.some((i) => i.invoice_number === invoice.invoice_number && i.invoice_id !== invoice.invoice_id);
    const short = invoice.lines.filter((l) => l.item_id && (ctx.db.core.items.find((i) => i.item_id === l.item_id)?.stock[invoice.branch_id] ?? 0) < l.quantity);
    const otherOverdue = state.invoices.find((i) => i.customer_id === invoice.customer_id && i.invoice_id !== invoice.invoice_id && statusOf(state, i) === "OVERDUE");
    const checks = [
      { check: "NUMBER_UNIQUE", ok: unique, blocking: true, message: unique ? "The invoice number is free." : "Another invoice has this number." },
      { check: "STOCK", ok: short.length === 0, blocking: true, message: short.length === 0 ? "Every item is in stock." : `Not enough stock: ${short.map((l) => l.description).join(", ")}.` },
      { check: "CUSTOMER_EMAIL", ok: Boolean(customer?.email), blocking: false, message: customer?.email ? `Sends to ${customer.email}.` : "The customer has no email address." },
      { check: "CUSTOMER_ACTIVE", ok: customer?.is_active ?? false, blocking: true, message: customer?.is_active ? "The customer is active." : "The customer is inactive." },
      { check: "CUSTOMER_OVERDUE", ok: !otherOverdue, blocking: false, message: otherOverdue ? `${otherOverdue.invoice_number} of this customer is overdue.` : "No other overdue invoice." },
    ];
    return { ready: invoice.stored === "DRAFT" && checks.every((c) => c.ok || !c.blocking), checks };
  });

  r.post("/sales/invoices/:id/send", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const channels = channelsOf(ctx.body);
    if (invoice.stored !== "DRAFT") throw conflict("INVOICE_ALREADY_SENT", "This invoice was already sent.");
    const customer = findCustomer(ctx.db, invoice.customer_id);
    if (!customer.is_active) throw conflict("CUSTOMER_INACTIVE", "This customer is inactive. Reactivate them to send the invoice.");
    if (channels.includes("EMAIL") && !customer.email) throw invalid("The customer has no email address.", { channels: "Add an email address to the customer first." });
    takeStock(ctx.db, invoice.branch_id, invoice.lines);
    const at = isoNow();
    Object.assign(invoice, { stored: "SENT", sent_at: at, updated_at: at, stock_taken: true });
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "SENT", previous_value: null, new_value: JSON.stringify({ channels }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  const notice = (action: string, check: (state: SalesState, invoice: DemoInvoice) => void) => (ctx: Ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    check(state, invoice);
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action, previous_value: null, new_value: ctx.body?.channels ? JSON.stringify({ channels: ctx.body.channels }) : null, user_id: ctx.user.user_id });
    return null;
  };
  r.post("/sales/invoices/:id/resend", notice("SENT", (_s, invoice) => {
    if (invoice.stored !== "SENT") throw conflict("INVOICE_NOT_SENT", "Only a sent invoice can be sent again.");
  }));
  r.post("/sales/invoices/:id/remind", notice("REMINDER", (state, invoice) => {
    const status = statusOf(state, invoice);
    if (!["SENT", "PARTIALLY_PAID", "OVERDUE"].includes(status)) throw conflict("INVOICE_NOT_OPEN", "Only an unpaid sent invoice can get a reminder.");
  }));
  r.post("/sales/invoices/:id/receipt", (ctx) => {
    channelsOf(ctx.body);
    return notice("RECEIPT_REQUESTED", (state, invoice) => {
      if (paidOf(state, invoice) <= 0) throw conflict("NO_PAYMENTS", "This invoice has no payment to send a receipt for.");
    })(ctx);
  });

  r.post("/sales/invoices/:id/payments", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    if (invoice.stored !== "SENT") throw conflict("INVOICE_NOT_PAYABLE", invoice.stored === "DRAFT" ? "Send the invoice before recording a payment." : "This invoice is cancelled.");
    const amount = Number(body.amount);
    const currency = body.currency as Currency;
    if (!(amount > 0)) throw invalid("Enter an amount above 0.", { amount: "Enter an amount above 0." });
    if (!CURRENCIES.includes(currency)) throw invalid("Choose USD or KHR.", { currency: "Choose USD or KHR." });
    if (!isDate(body.payment_date) || body.payment_date > today()) throw invalid("Enter a payment date that isn't in the future.", { payment_date: "Enter today or an earlier date." });
    const method = body.payment_method as PayMethod;
    if (!METHODS.includes(method)) throw invalid("Choose how it was paid.", { payment_method: "Choose a method." });
    if (!body.financial_account_id) throw invalid("Choose the account it went into.", { financial_account_id: "Choose an account." });
    const rate = rateOf(ctx.db);
    const applied = currency === invoice.currency ? amount : invoice.currency === "USD" ? amount / rate : amount * rate;
    const payment: DemoPayment = {
      payment_id: newId(),
      invoice_id: invoice.invoice_id,
      customer_id: invoice.customer_id,
      branch_id: invoice.branch_id,
      payment_date: body.payment_date,
      amount: money(currency, amount),
      currency,
      exchange_rate: rate,
      amount_applied: money(invoice.currency, applied),
      payment_method: method,
      reference_number: String(body.reference ?? "").trim() || null,
      notes: String(body.notes ?? "").trim() || null,
      status: "ACTIVE",
      reversed_at: null,
      reversal_reason: null,
      financial_account_id: String(body.financial_account_id),
      transaction_id: newId(),
      created_by_user_id: ctx.user.user_id,
      created_at: isoNow(),
    };
    state.payments.push(payment);
    invoice.updated_at = payment.created_at;
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "PAYMENT_RECORDED", previous_value: null, new_value: JSON.stringify({ amount: payment.amount, currency, payment_method: method }), user_id: ctx.user.user_id });
    return { payment_id: payment.payment_id, transaction_id: payment.transaction_id, amount_applied: payment.amount_applied, invoice: invoiceDetail(ctx.db, invoice), duplicate: false };
  });

  r.post("/sales/invoices/:id/payments/:paymentId/reverse", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const payment = state.payments.find((p) => p.payment_id === ctx.params.paymentId && p.invoice_id === invoice.invoice_id);
    if (!payment) throw notFound("Payment");
    if (payment.status === "REVERSED") throw conflict("PAYMENT_ALREADY_REVERSED", "This payment was already reversed.");
    const reason = reasonOf(ctx.body);
    Object.assign(payment, { status: "REVERSED", reversed_at: isoNow(), reversal_reason: reason });
    // A refund given for an overpayment can't exceed what is still paid
    invoice.refunded = Math.max(0, Math.min(invoice.refunded, paidOf(state, invoice) + invoice.refunded - invoice.total_amount));
    invoice.updated_at = isoNow();
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "PAYMENT_REVERSED", previous_value: null, new_value: JSON.stringify({ reason, amount: payment.amount }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  r.post("/sales/invoices/:id/refund-overpayment", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    if (!ctx.body?.financial_account_id) throw invalid("Choose the account the refund is paid from.", { financial_account_id: "Choose an account." });
    const extra = money(invoice.currency, paidOf(state, invoice) - invoice.total_amount);
    if (extra <= 0) throw conflict("NOT_OVERPAID", "This invoice isn't overpaid.");
    invoice.refunded = money(invoice.currency, invoice.refunded + extra);
    invoice.updated_at = isoNow();
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "OVERPAYMENT_REFUNDED", previous_value: null, new_value: JSON.stringify({ amount: extra, currency: invoice.currency }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  r.post("/sales/invoices/:id/cancel", (ctx) => {
    const state = salesState(ctx.db);
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const reason = reasonOf(ctx.body);
    if (invoice.stored === "CANCELLED") throw conflict("INVOICE_ALREADY_CANCELLED", "This invoice is already cancelled.");
    if (paidOf(state, invoice) > 0) throw conflict("INVOICE_HAS_PAYMENTS", "Reverse its payments before cancelling this invoice.");
    if (invoice.stock_taken) returnStock(ctx.db, invoice.branch_id, invoice.lines);
    Object.assign(invoice, { stored: "CANCELLED", cancel_reason: reason, stock_taken: false, updated_at: isoNow() });
    log(state, { record_type: "invoices", record_id: invoice.invoice_id, action: "CANCELLED", previous_value: null, new_value: JSON.stringify({ reason }), user_id: ctx.user.user_id });
    return invoiceDetail(ctx.db, invoice);
  });

  r.get("/sales/invoices/:id/history", (ctx) => {
    const invoice = visibleInvoice(ctx, ctx.params.id);
    return salesState(ctx.db)
      .logs.filter((l) => l.record_type === "invoices" && l.record_id === invoice.invoice_id)
      .sort((a, b) => a.change_at.localeCompare(b.change_at))
      .map((l) => ({ ...l, business_id: ctx.db.core.business.business_id }));
  });

  r.get("/sales/invoices/:id/pdf", (ctx) => {
    const { db } = ctx;
    const invoice = visibleInvoice(ctx, ctx.params.id);
    const d = invoiceDetail(db, invoice);
    const fmt = (n: number) => (invoice.currency === "KHR" ? `${Math.round(n).toLocaleString("en-US")} KHR` : `$${n.toFixed(2)}`);
    const lines = [
      `${db.core.business.business_name} - ${d.branch_name}`,
      `Bill to: ${d.customer.customer_name}`,
      `Invoice date: ${invoice.invoice_date}   Due: ${invoice.due_date}`,
      `Status: ${d.status}`,
      "",
      ...invoice.lines.map((l) => `${l.description}  ${l.quantity} x ${fmt(l.unit_price)} = ${fmt(l.line_total)}`),
      "",
      `Subtotal: ${fmt(invoice.subtotal)}`,
      ...(invoice.discount_amount ? [`Discount: -${fmt(invoice.discount_amount)}`] : []),
      ...(invoice.tax_amount ? [`Tax: ${fmt(invoice.tax_amount)}`] : []),
      `Total: ${fmt(invoice.total_amount)}`,
      `Paid: ${fmt(d.amount_paid)}   Balance due: ${fmt(d.balance_due)}`,
      ...(invoice.notes ? ["", invoice.notes] : []),
    ];
    return new Response(samplePdf(`Invoice ${invoice.invoice_number}`, lines) as BodyInit, {
      headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="${invoice.invoice_number}.pdf"` },
    });
  });
}
