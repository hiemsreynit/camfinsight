import "server-only";

import { conflict, invalid, notFound, paginate, sortRows } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { DAY_MS, ageInDays, isoNow, newId, round2 } from "../../core/util";
import {
  type Currency,
  type DemoSale,
  type DemoSaleLine,
  type PayMethod,
  type SaleSource,
  type SalesState,
  accountName,
  branchName,
  changePercent,
  findItem,
  log,
  money,
  paidOf,
  priceIn,
  returnStock,
  salesState,
  statusOf,
  takeStock,
  thisMonth,
  toUsd,
  today,
  usableBranch,
  userName,
} from "./state";

const METHODS: PayMethod[] = ["CASH", "KHQR", "ABA", "WING", "CARD", "OTHER"];
const SOURCES: SaleSource[] = ["WALK_IN", "POS", "SHOPIFY", "WEBILL365", "FILE_IMPORT"];
const ONLINE: SaleSource[] = ["SHOPIFY", "WEBILL365"];

/** The Cambodia-time day of an ISO timestamp */
const dayOf = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const prevMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

function visibleSale(ctx: Ctx, id: string): DemoSale {
  const sale = salesState(ctx.db).sales.find((s) => s.sale_id === id);
  if (!sale || (ctx.user.role_name === "BRANCH_MANAGER" && sale.branch_id !== ctx.user.branch_id)) throw notFound("Sale");
  return sale;
}

const lineOut = (l: DemoSaleLine) => ({
  invoice_item_id: l.sale_item_id,
  sale_item_id: l.sale_item_id,
  item_id: l.item_id,
  item_name: l.item_name,
  description: l.item_name,
  quantity: l.quantity,
  quantity_sold: l.quantity,
  unit_price: l.unit_price,
  unit_cost: l.unit_cost,
  line_total: l.line_total,
});

function saleDetail(db: DemoDb, s: DemoSale) {
  return {
    sale_id: s.sale_id,
    sale_reference: s.sale_reference,
    source: s.source,
    sale_date: s.sale_date,
    status: s.status,
    currency: s.currency,
    subtotal: s.subtotal,
    discount_amount: s.discount_amount,
    tax_amount: s.tax_amount,
    shipping_amount: s.shipping_amount,
    total_amount: s.total_amount,
    payment_method: s.payment_method,
    financial_account_id: s.financial_account_id,
    account_name: accountName(db, s.financial_account_id),
    branch_id: s.branch_id,
    branch_name: branchName(db, s.branch_id),
    transaction_id: s.transaction_id,
    recorded_by_user_id: s.recorded_by_user_id,
    recorded_by_name: userName(db, s.recorded_by_user_id),
    reversed_at: s.reversed_at,
    reverse_reason: s.reverse_reason,
    reversed_by_user_id: s.reversed_by_user_id,
    reversed_by_name: userName(db, s.reversed_by_user_id),
    created_at: s.created_at,
    items: s.lines.map(lineOut),
  };
}

function saleRow(db: DemoDb, s: DemoSale) {
  return {
    sale_id: s.sale_id,
    sale_date: s.sale_date,
    sale_reference: s.sale_reference,
    items_summary: s.lines.map((l) => `${l.item_name} ×${l.quantity}`).join(", "),
    payment_method: s.payment_method,
    financial_account_id: s.financial_account_id,
    account_name: accountName(db, s.financial_account_id),
    branch_id: s.branch_id,
    branch_name: branchName(db, s.branch_id),
    total_amount: s.total_amount,
    currency: s.currency,
    source: s.source,
    status: s.status,
  };
}

function nextReference(state: SalesState): string {
  const max = state.sales.reduce((m, s) => {
    const match = /^SL-(\d+)$/.exec(s.sale_reference);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `SL-${String(max + 1).padStart(5, "0")}`;
}

/** One line of sold items: a sale's line, or a sent invoice's (source INVOICE) */
type ItemLine = { date: string; day: string; item_id: string; item_name: string; quantity: number; unit_price: number; total: number; currency: Currency; branch_id: string; source: string; document_id: string; reference: string };

function itemLines(db: DemoDb, scope: string | null): ItemLine[] {
  const state = salesState(db);
  const out: ItemLine[] = [];
  for (const s of state.sales) {
    if (s.status !== "COMPLETED" || (scope && s.branch_id !== scope)) continue;
    for (const l of s.lines) {
      out.push({ date: s.sale_date, day: dayOf(s.sale_date), item_id: l.item_id, item_name: l.item_name, quantity: l.quantity, unit_price: l.unit_price, total: l.line_total, currency: s.currency, branch_id: s.branch_id, source: s.source, document_id: s.sale_id, reference: s.sale_reference });
    }
  }
  for (const i of state.invoices) {
    if (i.stored !== "SENT" || (scope && i.branch_id !== scope)) continue;
    for (const l of i.lines) {
      if (!l.item_id) continue;
      out.push({ date: i.invoice_date, day: i.invoice_date, item_id: l.item_id, item_name: l.item_name ?? l.description, quantity: l.quantity, unit_price: l.unit_price, total: l.line_total, currency: i.currency, branch_id: i.branch_id, source: "INVOICE", document_id: i.invoice_id, reference: i.invoice_number });
    }
  }
  return out;
}

function itemSalesSummary(ctx: Ctx) {
  const { db, query } = ctx;
  const month = query.get("month") || thisMonth();
  const lines = itemLines(db, ctx.branchScope(query.get("branchId")));
  const figures = (m: string) => {
    const kept = lines.filter((l) => l.day.slice(0, 7) === m);
    const byItem = new Map<string, { item_id: string; item_name: string; units: number; revenue: number }>();
    for (const l of kept) {
      const row = byItem.get(l.item_id) ?? { item_id: l.item_id, item_name: l.item_name, units: 0, revenue: 0 };
      row.units += l.quantity;
      row.revenue = round2(row.revenue + toUsd(db, l.total, l.currency));
      byItem.set(l.item_id, row);
    }
    const top = [...byItem.values()].sort((a, b) => b.revenue - a.revenue)[0] ?? null;
    return {
      units: kept.reduce((s, l) => s + l.quantity, 0),
      revenue: round2(kept.reduce((s, l) => s + toUsd(db, l.total, l.currency), 0)),
      online: round2(kept.filter((l) => ONLINE.includes(l.source as SaleSource)).reduce((s, l) => s + toUsd(db, l.total, l.currency), 0)),
      top,
    };
  };
  const now = figures(month);
  const before = figures(prevMonth(month));
  return {
    month,
    units_sold: now.units,
    units_sold_change_percent: changePercent(now.units, before.units),
    item_revenue: now.revenue,
    item_revenue_change_percent: changePercent(now.revenue, before.revenue),
    top_item: now.top,
    online_sales: now.online,
    online_sales_change_percent: changePercent(now.online, before.online),
  };
}

function salesSummary(ctx: Ctx) {
  const { db, query } = ctx;
  const date = query.get("date") || today();
  const compared = shiftDay(date, -1);
  const scope = ctx.branchScope(query.get("branchId"));
  const of = (day: string) => {
    const kept = salesState(db).sales.filter((s) => s.status === "COMPLETED" && (!scope || s.branch_id === scope) && dayOf(s.sale_date) === day);
    const total = round2(kept.reduce((sum, s) => sum + toUsd(db, s.total_amount, s.currency), 0));
    const khqr = kept.filter((s) => s.payment_method === "KHQR").reduce((sum, s) => sum + toUsd(db, s.total_amount, s.currency), 0);
    return { total, count: kept.length, average: kept.length ? round2(total / kept.length) : 0, khqr: total ? Math.round((khqr / total) * 1000) / 10 : 0 };
  };
  const a = of(date);
  const b = of(compared);
  return {
    date,
    compared_with: compared,
    total: a.total,
    total_change_percent: changePercent(a.total, b.total),
    count: a.count,
    count_change_percent: changePercent(a.count, b.count),
    average_sale: a.average,
    average_sale_change_percent: changePercent(a.average, b.average),
    khqr_share_percent: a.khqr,
    khqr_share_change_points: b.count ? Math.round((a.khqr - b.khqr) * 10) / 10 : null,
  };
}

function overview(ctx: Ctx) {
  const { db, query } = ctx;
  const state = salesState(db);
  const month = query.get("month") || thisMonth();
  const scope = ctx.branchScope(query.get("branchId"));
  const sales = state.sales.filter((s) => s.status === "COMPLETED" && (!scope || s.branch_id === scope));
  const invoices = state.invoices.filter((i) => i.stored === "SENT" && (!scope || i.branch_id === scope));
  const usdSale = (s: DemoSale) => toUsd(db, s.total_amount, s.currency);
  const figures = (m: string) => {
    const inMonth = sales.filter((s) => dayOf(s.sale_date).slice(0, 7) === m);
    const online = round2(inMonth.filter((s) => ONLINE.includes(s.source)).reduce((sum, s) => sum + usdSale(s), 0));
    const walkIn = round2(inMonth.filter((s) => !ONLINE.includes(s.source)).reduce((sum, s) => sum + usdSale(s), 0));
    const wholesale = round2(invoices.filter((i) => i.invoice_date.slice(0, 7) === m).reduce((sum, i) => sum + toUsd(db, i.total_amount, i.currency), 0));
    return { online, walkIn, wholesale, total: round2(online + walkIn + wholesale) };
  };
  const now = figures(month);
  const before = figures(prevMonth(month));

  const weeks: { week_start: string; wholesale: number; walk_in: number; online: number }[] = [];
  const first = `${month}-01`;
  const lastDay = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  for (let d = 1; d <= lastDay; d += 7) {
    const start = shiftDay(first, d - 1);
    const end = shiftDay(first, Math.min(lastDay, d + 6) - 1);
    const inWeek = (day: string) => day >= start && day <= end;
    weeks.push({
      week_start: start,
      wholesale: round2(invoices.filter((i) => inWeek(i.invoice_date)).reduce((sum, i) => sum + toUsd(db, i.total_amount, i.currency), 0)),
      walk_in: round2(sales.filter((s) => !ONLINE.includes(s.source) && inWeek(dayOf(s.sale_date))).reduce((sum, s) => sum + usdSale(s), 0)),
      online: round2(sales.filter((s) => ONLINE.includes(s.source) && inWeek(dayOf(s.sale_date))).reduce((sum, s) => sum + usdSale(s), 0)),
    });
  }

  let outstanding = 0;
  let overdueAmount = 0;
  let openCount = 0;
  let overdueCount = 0;
  const attention: { invoice_id: string; invoice_number: string; customer_id: string; customer_name: string; balance_due: number; currency: Currency; due_date: string; days_overdue: number; status: string }[] = [];
  const byCustomer = new Map<string, { customer_id: string; customer_name: string; invoiced_amount: number; invoice_count: number }>();
  for (const i of invoices) {
    const name = db.core.customers.find((c) => c.customer_id === i.customer_id)?.customer_name ?? "";
    const status = statusOf(state, i);
    const balance = money(i.currency, i.total_amount - paidOf(state, i));
    if (balance > 0) {
      outstanding += toUsd(db, balance, i.currency);
      openCount += 1;
      const overdue = status === "OVERDUE";
      if (overdue) {
        overdueAmount += toUsd(db, balance, i.currency);
        overdueCount += 1;
      }
      if (overdue || -ageInDays(i.due_date) <= 7) {
        attention.push({ invoice_id: i.invoice_id, invoice_number: i.invoice_number, customer_id: i.customer_id, customer_name: name, balance_due: balance, currency: i.currency, due_date: i.due_date, days_overdue: Math.max(0, ageInDays(i.due_date)), status });
      }
    }
    if (i.invoice_date.slice(0, 7) === month) {
      const row = byCustomer.get(i.customer_id) ?? { customer_id: i.customer_id, customer_name: name, invoiced_amount: 0, invoice_count: 0 };
      row.invoiced_amount = round2(row.invoiced_amount + toUsd(db, i.total_amount, i.currency));
      row.invoice_count += 1;
      byCustomer.set(i.customer_id, row);
    }
  }

  return {
    month,
    total_sales: now.total,
    total_sales_change_percent: changePercent(now.total, before.total),
    wholesale_invoiced: now.wholesale,
    walk_in_sales: now.walkIn,
    online_sales: now.online,
    outstanding: { amount: round2(outstanding), open_count: openCount, overdue_amount: round2(overdueAmount), overdue_count: overdueCount },
    sales_by_week: weeks,
    sales_by_source: [
      { source: "WHOLESALE", amount: now.wholesale },
      { source: "WALK_IN", amount: now.walkIn },
      { source: "ONLINE", amount: now.online },
    ],
    invoices_needing_attention: attention.sort((a, b) => b.days_overdue - a.days_overdue).slice(0, 6),
    top_customers: [...byCustomer.values()].sort((a, b) => b.invoiced_amount - a.invoiced_amount).slice(0, 5),
  };
}

export function registerRecords(r: Router) {
  r.get("/sales/overview", overview);
  r.get("/sales/summary", salesSummary);
  r.get("/sales/item-sales/summary", itemSalesSummary);

  r.get("/sales/item-sales", (ctx) => {
    const { db, query } = ctx;
    const term = (query.get("search") ?? "").trim().toLowerCase();
    const from = query.get("from");
    const to = query.get("to");
    const source = query.get("source");
    const itemId = query.get("itemId");
    const rows = itemLines(db, ctx.branchScope(query.get("branchId")))
      .filter(
        (l) =>
          (!term || l.item_name.toLowerCase().includes(term) || l.reference.toLowerCase().includes(term)) &&
          (!from || l.day >= from) &&
          (!to || l.day <= to) &&
          (!source || l.source === source) &&
          (!itemId || l.item_id === itemId),
      )
      .map((l) => ({ date: l.date, item_id: l.item_id, item_name: l.item_name, quantity: l.quantity, unit_price: l.unit_price, total: l.total, currency: l.currency, branch_id: l.branch_id, branch_name: branchName(db, l.branch_id), source: l.source, document_id: l.document_id, reference: l.reference }));
    return paginate(sortRows(rows, query, "date,desc"), query);
  });

  r.get("/sales", (ctx) => {
    const { db, query } = ctx;
    const scope = ctx.branchScope(query.get("branchId"));
    const term = (query.get("search") ?? "").trim().toLowerCase();
    const pick = (k: string) => query.get(k);
    const rows = salesState(db)
      .sales.filter((s) => !scope || s.branch_id === scope)
      .map((s) => saleRow(db, s))
      .filter(
        (row) =>
          (!term || row.sale_reference.toLowerCase().includes(term) || row.items_summary.toLowerCase().includes(term)) &&
          (!pick("from") || dayOf(row.sale_date) >= pick("from")!) &&
          (!pick("to") || dayOf(row.sale_date) <= pick("to")!) &&
          (!pick("paymentMethod") || row.payment_method === pick("paymentMethod")) &&
          (!pick("financialAccountId") || row.financial_account_id === pick("financialAccountId")) &&
          (!pick("source") || row.source === pick("source")) &&
          (!pick("status") || row.status === pick("status")),
      );
    return paginate(sortRows(rows, query, "sale_date,desc"), query);
  });

  r.get("/sales/:id", (ctx) => saleDetail(ctx.db, visibleSale(ctx, ctx.params.id)));

  r.post("/sales", (ctx) => {
    const { db } = ctx;
    const state = salesState(db);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const branchId = usableBranch(ctx, body.branch_id as string);
    const currency = body.currency as Currency;
    if (currency !== "USD" && currency !== "KHR") throw invalid("Choose USD or KHR.", { currency: "Choose USD or KHR." });
    const method = body.payment_method as PayMethod;
    if (!METHODS.includes(method)) throw invalid("Choose how the customer paid.", { payment_method: "Choose a payment method." });
    if (!body.financial_account_id) throw invalid("Choose the account the money went into.", { financial_account_id: "Choose an account." });
    const raw = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
    if (raw.length === 0) throw invalid("Add at least one item.", { items: "Add at least one item." });
    const lines: DemoSaleLine[] = raw.map((line, index) => {
      const item = findItem(db, String(line.item_id ?? ""));
      if (!item.is_active) throw invalid(`${item.item_name} is inactive.`, { [`items[${index}].item_id`]: "Choose an active item." });
      const quantity = Number(line.quantity);
      if (!(quantity > 0)) throw invalid(`Enter a quantity above 0 for ${item.item_name}.`, { [`items[${index}].quantity`]: "Enter a quantity above 0." });
      const unit_price = line.unit_price === undefined || line.unit_price === null ? priceIn(db, item.selling_price, currency) : money(currency, Number(line.unit_price));
      if (!(unit_price >= 0)) throw invalid(`The price of ${item.item_name} can't be negative.`, { [`items[${index}].unit_price`]: "Enter 0 or more." });
      return { sale_item_id: newId(), item_id: item.item_id, item_name: item.item_name, quantity, unit_price, unit_cost: item.cost_price, line_total: money(currency, quantity * unit_price) };
    });
    const subtotal = money(currency, lines.reduce((s, l) => s + l.line_total, 0));
    const discount = money(currency, Number(body.discount_amount) || 0);
    const tax = money(currency, Number(body.tax_amount) || 0);
    if (discount < 0 || discount > subtotal) throw invalid("The discount can't be more than the subtotal.", { discount_amount: "Enter an amount up to the subtotal." });
    if (tax < 0) throw invalid("The tax can't be negative.", { tax_amount: "Enter 0 or more." });
    const saleDate = typeof body.sale_date === "string" && body.sale_date ? new Date(body.sale_date).toISOString() : isoNow();
    if (Date.parse(saleDate) > Date.now() + 5 * 60_000) throw invalid("The sale date can't be in the future.", { sale_date: "Enter now or an earlier time." });
    const source = SOURCES.includes(body.source as SaleSource) ? (body.source as SaleSource) : "WALK_IN";
    takeStock(db, branchId, lines);
    const sale: DemoSale = {
      sale_id: newId(),
      sale_reference: nextReference(state),
      source,
      sale_date: saleDate,
      status: "COMPLETED",
      currency,
      subtotal,
      discount_amount: discount,
      tax_amount: tax,
      shipping_amount: 0,
      total_amount: money(currency, subtotal - discount + tax),
      payment_method: method,
      financial_account_id: String(body.financial_account_id),
      branch_id: branchId,
      transaction_id: newId(),
      recorded_by_user_id: ctx.user.user_id,
      reversed_at: null,
      reverse_reason: null,
      reversed_by_user_id: null,
      created_at: isoNow(),
      lines,
    };
    state.sales.push(sale);
    log(state, { record_type: "sales", record_id: sale.sale_id, action: "CREATED", previous_value: null, new_value: JSON.stringify({ total_amount: sale.total_amount, currency }), user_id: ctx.user.user_id });
    return saleDetail(db, sale);
  });

  r.post("/sales/:id/reverse", (ctx) => {
    const state = salesState(ctx.db);
    const sale = visibleSale(ctx, ctx.params.id);
    const reason = String(ctx.body?.reason ?? "").trim();
    if (!reason) throw invalid("Enter a reason.", { reason: "Enter a reason." });
    if (sale.status === "REVERSED") throw conflict("SALE_ALREADY_REVERSED", "This sale was already reversed.");
    returnStock(ctx.db, sale.branch_id, sale.lines);
    Object.assign(sale, { status: "REVERSED", reversed_at: isoNow(), reverse_reason: reason, reversed_by_user_id: ctx.user.user_id });
    log(state, { record_type: "sales", record_id: sale.sale_id, action: "REVERSED", previous_value: null, new_value: JSON.stringify({ reason }), user_id: ctx.user.user_id });
    return saleDetail(ctx.db, sale);
  });
}
