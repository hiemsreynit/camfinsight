import "server-only";

import { storeUpload } from "../../core/files";
import { DemoError, conflict, forbidden, invalid, notFound, paginate, search, sortRows } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { isoNow, newId } from "../../core/util";
import {
  type BillLineRec,
  type BillRec,
  type Currency,
  type FinanceState,
  balanceOf,
  financeState,
  lineOf,
  log,
  roundIn,
  subtotalOf,
  today,
  toUsdAmount,
  totalOf,
} from "./state";

const rate = (db: DemoDb) => db.core.business.exchange_rate;

export function billStatus(state: FinanceState, bill: BillRec) {
  if (bill.cancelled_at) return "CANCELLED" as const;
  if (!bill.confirmed) return "DRAFT" as const;
  const total = totalOf(bill);
  const balance = balanceOf(state, bill.bill_id, total);
  if (balance <= 0) return "PAID" as const;
  if (bill.due_date && bill.due_date < today()) return "OVERDUE" as const;
  return balance < total ? ("PARTIALLY_PAID" as const) : ("OPEN" as const);
}

function billRow(db: DemoDb, bill: BillRec) {
  const state = financeState(db);
  const total = totalOf(bill);
  const subtotal = subtotalOf(bill.lines, bill.currency);
  const status = billStatus(state, bill);
  const r = rate(db);
  return {
    bill_id: bill.bill_id,
    business_id: db.core.business.business_id,
    branch_id: bill.branch_id,
    bill_number: bill.bill_number,
    supplier_name: bill.supplier_name,
    bill_date: bill.bill_date,
    due_date: bill.due_date,
    business_category_id: bill.business_category_id,
    subtotal,
    tax_amount: bill.tax_amount,
    tax_rate: subtotal > 0 ? Math.round((bill.tax_amount / subtotal) * 10000) / 100 : 0,
    total_amount: total,
    balance_due: status === "CANCELLED" ? 0 : balanceOf(state, bill.bill_id, total),
    currency: bill.currency,
    exchange_rate: r,
    usd_equivalent: toUsdAmount(total, bill.currency, r),
    status,
    cancellation_reason: bill.cancellation_reason,
    cancelled_by: bill.cancelled_by,
    cancelled_at: bill.cancelled_at,
    document_id: null,
    attachment: bill.attachment,
    created_by: bill.created_by,
    created_at: bill.created_at,
    updated_at: bill.updated_at,
  };
}

function billDetail(db: DemoDb, bill: BillRec) {
  const state = financeState(db);
  return {
    ...billRow(db, bill),
    line_items: bill.lines.map((l) => ({ ...l })),
    payments: state.payments
      .filter((p) => p.bill_id === bill.bill_id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((p) => ({
        bill_payment_id: p.bill_payment_id,
        bill_id: p.bill_id,
        financial_account_id: p.financial_account_id,
        transaction_id: p.transaction_id,
        payment_date: p.payment_date,
        amount: p.amount,
        currency: p.currency,
        exchange_rate: p.exchange_rate,
        usd_equivalent: toUsdAmount(p.amount, p.currency, p.exchange_rate),
        payment_method: p.payment_method,
        reference_number: p.reference_number,
        status: p.status,
        reversal_reason: p.reversal_reason,
        reversed_by: p.reversed_by,
        reversed_at: p.reversed_at,
        created_by: p.created_by,
        created_at: p.created_at,
        updated_at: p.updated_at,
      })),
    document: null,
  };
}

function findBill(ctx: Ctx, id: string): BillRec {
  const bill = financeState(ctx.db).bills.find((b) => b.bill_id === id);
  const scope = ctx.branchScope(null);
  if (!bill || (scope && bill.branch_id !== scope)) throw notFound("Bill");
  return bill;
}

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
const isDay = (value: string | null) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value);

function readLines(raw: unknown, currency: Currency): BillLineRec[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw invalid("line_items must be a list.");
  return raw.map((item, index) => {
    const line = (item ?? {}) as Record<string, unknown>;
    const description = typeof line.description === "string" ? line.description.trim() : "";
    const quantity = Number(line.quantity);
    const unitPrice = Number(line.unit_price);
    if (description.length > 200) throw invalid(`line_items[${index}].description is at most 200 characters`);
    if (!Number.isFinite(quantity) || quantity < 0 || !Number.isFinite(unitPrice) || unitPrice < 0) throw invalid(`line_items[${index}] has an invalid quantity or unit price`);
    return lineOf(description, quantity, unitPrice, currency);
  });
}

function checkReady(db: DemoDb, bill: BillRec) {
  if (!bill.due_date) throw invalid("Due date is required to save an open bill.", { due_date: "REQUIRED" });
  if (bill.bill_date && bill.due_date < bill.bill_date) throw invalid("Due date can't be before the bill date.", { due_date: "BEFORE_BILL_DATE" });
  if (!bill.business_category_id) throw invalid("Category is required to save an open bill.", { business_category_id: "REQUIRED" });
  const category = db.core.financialCategories.find((c) => c.category_id === bill.business_category_id);
  if (!category || (category.category_type !== "EXPENSE" && category.category_name !== "Uncategorised")) throw invalid("Pick an expense category.", { business_category_id: "INVALID" });
  if (bill.lines.length === 0 || totalOf(bill) <= 0) throw invalid("Add at least one line with an amount.", { line_items: "REQUIRED" });
}

/** Applies a create or PUT body; on PUT a field left out keeps its value. */
function applyBody(ctx: Ctx, bill: BillRec, body: Record<string, unknown>, isCreate: boolean) {
  const has = (key: string) => isCreate || key in body;
  if (has("supplier_name")) {
    const supplier = text(body.supplier_name);
    if (!supplier) throw invalid("Supplier is required.", { supplier_name: "REQUIRED" });
    if (supplier.length > 100) throw invalid("Supplier is at most 100 characters.", { supplier_name: "TOO_LONG" });
    bill.supplier_name = supplier;
  }
  if (has("currency")) {
    if (body.currency !== "USD" && body.currency !== "KHR") throw invalid("Currency is USD or KHR.", { currency: "INVALID" });
    bill.currency = body.currency;
  }
  if (has("bill_number")) bill.bill_number = text(body.bill_number);
  if (has("bill_date")) bill.bill_date = text(body.bill_date);
  if (has("due_date")) bill.due_date = text(body.due_date);
  if (!isDay(bill.bill_date) || !isDay(bill.due_date)) throw invalid("Dates are YYYY-MM-DD.");
  if (has("business_category_id")) bill.business_category_id = text(body.business_category_id);
  if (has("line_items")) bill.lines = readLines(body.line_items, bill.currency);
  else if (has("currency")) bill.lines = bill.lines.map((l) => lineOf(l.description, l.quantity, l.unit_price, bill.currency));
  if (has("tax")) {
    const tax = Number(body.tax ?? 0);
    if (!Number.isFinite(tax) || tax < 0) throw invalid("Tax can't be negative.", { tax: "NEGATIVE" });
    bill.tax_amount = roundIn(tax, bill.currency);
  }
  if (has("attachment")) bill.attachment = text(body.attachment);
  if (has("branch_id")) {
    const scope = ctx.branchScope(null);
    const requested = scope ?? text(body.branch_id) ?? bill.branch_id;
    const branch = ctx.db.core.branches.find((b) => b.branch_id === requested);
    if (!branch) throw invalid("Branch not found.", { branch_id: "NOT_FOUND" });
    if (!branch.is_active) throw new DemoError(400, "BRANCH_INACTIVE", `'${branch.branch_name}' is turned off. Pick another branch.`);
    bill.branch_id = branch.branch_id;
  }
}

export function registerBills(r: Router) {
  r.get("/financial-records/bills", (ctx) => {
    const { db, query } = ctx;
    const state = financeState(db);
    const scope = ctx.branchScope(query.get("branchId"));
    const status = query.get("status")?.toUpperCase() || null;
    let rows = state.bills.filter((b) => !scope || b.branch_id === scope).map((b) => billRow(db, b));
    if (status) rows = rows.filter((b) => b.status === status);
    rows = search(rows, query.get("search"), ["supplier_name", "bill_number"]);
    rows = sortRows(rows, query, "bill_date,desc");
    return paginate(rows, query);
  });

  r.get("/financial-records/bills/suppliers", (ctx) => {
    const state = financeState(ctx.db);
    const scope = ctx.branchScope(null);
    const map = new Map<string, { supplier_name: string; open_bills_count: number; total_open_amount: number }>();
    for (const bill of state.bills) {
      if (scope && bill.branch_id !== scope) continue;
      const entry = map.get(bill.supplier_name) ?? { supplier_name: bill.supplier_name, open_bills_count: 0, total_open_amount: 0 };
      const status = billStatus(state, bill);
      if (status === "OPEN" || status === "PARTIALLY_PAID" || status === "OVERDUE") {
        entry.open_bills_count += 1;
        entry.total_open_amount += toUsdAmount(balanceOf(state, bill.bill_id, totalOf(bill)), bill.currency, rate(ctx.db));
      }
      map.set(bill.supplier_name, entry);
    }
    const list = [...map.values()].map((s) => ({ ...s, total_open_amount: Math.round(s.total_open_amount * 100) / 100 })).sort((a, b) => a.supplier_name.localeCompare(b.supplier_name));
    return search(list, ctx.query.get("search"), ["supplier_name"]);
  });

  r.get("/financial-records/bills/:id", (ctx) => billDetail(ctx.db, findBill(ctx, ctx.params.id)));

  r.post("/financial-records/bills", (ctx) => {
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const at = isoNow();
    const bill: BillRec = {
      bill_id: newId(),
      branch_id: "",
      bill_number: null,
      supplier_name: "",
      bill_date: null,
      due_date: null,
      business_category_id: null,
      currency: "USD",
      tax_amount: 0,
      lines: [],
      confirmed: body.confirm === true,
      cancellation_reason: null,
      cancelled_by: null,
      cancelled_at: null,
      attachment: null,
      created_by: ctx.user.user_id,
      created_at: at,
      updated_at: at,
    };
    if (!text(body.branch_id) && !ctx.branchScope(null)) body.branch_id = ctx.db.core.branches.find((b) => b.is_main_branch)?.branch_id;
    applyBody(ctx, bill, body, true);
    if (bill.confirmed) checkReady(ctx.db, bill);
    const state = financeState(ctx.db);
    state.bills.push(bill);
    if (bill.attachment) log(state, bill.bill_id, "BILL_READ", null, null, at, ctx.user.user_id);
    log(state, bill.bill_id, "CREATED", null, bill.confirmed ? "OPEN" : "DRAFT", at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.put("/financial-records/bills/:id", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    const state = financeState(ctx.db);
    const status = billStatus(state, bill);
    if (status === "CANCELLED" || status === "PAID") throw conflict("BILL_NOT_EDITABLE", `This bill is ${status === "PAID" ? "paid" : "cancelled"} and can't be changed.`);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const draft: BillRec = { ...bill, lines: [...bill.lines] };
    applyBody(ctx, draft, body, false);
    const confirming = !bill.confirmed && body.confirm === true;
    if (confirming) draft.confirmed = true;
    if (draft.confirmed) checkReady(ctx.db, draft);
    const paid = totalOf(bill) - balanceOf(state, bill.bill_id, totalOf(bill));
    if (paid > 0 && totalOf(draft) < paid) throw invalid("The total can't be less than what is already paid.", { total_amount: "TOO_SMALL" });
    draft.updated_at = isoNow();
    Object.assign(bill, draft);
    log(state, bill.bill_id, "UPDATED", null, null, draft.updated_at, ctx.user.user_id);
    if (confirming) log(state, bill.bill_id, "CONFIRMED", "DRAFT", "OPEN", draft.updated_at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.delete("/financial-records/bills/:id", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    if (bill.confirmed) throw conflict("BILL_NOT_DRAFT", "Only a draft bill can be deleted. Cancel it instead.");
    const state = financeState(ctx.db);
    state.bills = state.bills.filter((b) => b.bill_id !== bill.bill_id);
    state.billLog = state.billLog.filter((l) => l.bill_id !== bill.bill_id);
    return null;
  });

  r.post("/financial-records/bills/:id/confirm", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    if (bill.confirmed) throw conflict("BILL_NOT_DRAFT", "This bill is already open.");
    checkReady(ctx.db, bill);
    bill.confirmed = true;
    bill.updated_at = isoNow();
    log(financeState(ctx.db), bill.bill_id, "CONFIRMED", "DRAFT", "OPEN", bill.updated_at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.post("/financial-records/bills/:id/cancel", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    const state = financeState(ctx.db);
    const status = billStatus(state, bill);
    const reason = text(ctx.body?.cancellation_reason);
    if (!reason) throw invalid("Enter a reason for cancelling.", { cancellation_reason: "REQUIRED" });
    if (reason.length > 500) throw invalid("The reason is at most 500 characters.", { cancellation_reason: "TOO_LONG" });
    if (status === "DRAFT") throw conflict("BILL_IS_DRAFT", "A draft bill is deleted, not cancelled.");
    if (status === "CANCELLED") throw conflict("BILL_ALREADY_CANCELLED", "This bill is already cancelled.");
    if (state.payments.some((p) => p.bill_id === bill.bill_id && p.status === "ACTIVE")) throw conflict("BILL_HAS_PAYMENTS", "A bill with active payments can't be cancelled. Reverse the payments first.");
    const at = isoNow();
    bill.cancellation_reason = reason;
    bill.cancelled_by = ctx.user.user_id;
    bill.cancelled_at = at;
    bill.updated_at = at;
    log(state, bill.bill_id, "CANCELLED", status, reason, at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.get("/financial-records/bills/:id/history", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    return financeState(ctx.db)
      .billLog.filter((l) => l.bill_id === bill.bill_id)
      .map((l, order) => ({ row: l, order }))
      .sort((a, b) => b.row.change_at.localeCompare(a.row.change_at) || b.order - a.order)
      .map(({ row }) => ({ change_log_id: row.change_log_id, record_id: bill.bill_id, action: row.action, previous_value: row.previous_value, new_value: row.new_value, change_at: row.change_at, user_id: row.user_id }));
  });

  // Booked expenses that could be this bill's payment come from banking's transactions; none are offered here
  r.get("/financial-records/bills/:id/payment-candidates", (ctx) => {
    findBill(ctx, ctx.params.id);
    return [];
  });

  r.post("/financial-records/bills/:id/payments", (ctx) => {
    const bill = findBill(ctx, ctx.params.id);
    const state = financeState(ctx.db);
    const status = billStatus(state, bill);
    if (status === "DRAFT") throw conflict("BILL_IS_DRAFT", "Save the bill first. You can record payments once it's open.");
    if (status === "CANCELLED") throw conflict("BILL_CANCELLED", "Cancelled bills can't be paid.");
    if (status === "PAID") throw conflict("BILL_ALREADY_PAID", "This bill is already paid in full.");
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const total = totalOf(bill);
    const before = balanceOf(state, bill.bill_id, total);
    const amount = roundIn(Number(body.amount), bill.currency);
    const fields = readPayment(body, bill, before, true);
    const at = isoNow();
    const id = newId();
    state.payments.push({
      bill_payment_id: id,
      bill_id: bill.bill_id,
      financial_account_id: fields.financial_account_id!,
      transaction_id: text(body.existing_transaction_id) ?? newId(),
      payment_date: fields.payment_date!,
      amount,
      currency: bill.currency,
      exchange_rate: rate(ctx.db),
      payment_method: fields.payment_method ?? "CASH",
      reference_number: fields.reference_number ?? null,
      status: "ACTIVE",
      reversal_reason: null,
      reversed_by: null,
      reversed_at: null,
      created_by: ctx.user.user_id,
      created_at: at,
      updated_at: at,
    });
    bill.updated_at = at;
    log(state, bill.bill_id, "PAYMENT_RECORDED", String(before), String(roundIn(before - amount, bill.currency)), at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.put("/financial-records/payments/:id", (ctx) => {
    const { payment, bill, state } = findPayment(ctx);
    if (payment.status !== "ACTIVE") throw conflict("PAYMENT_REVERSED", "A reversed payment can't be edited.");
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const total = totalOf(bill);
    const before = balanceOf(state, bill.bill_id, total);
    const fields = readPayment(body, bill, before + payment.amount, false);
    const amount = "amount" in body ? roundIn(Number(body.amount), bill.currency) : payment.amount;
    const at = isoNow();
    Object.assign(payment, {
      ...(fields.financial_account_id ? { financial_account_id: fields.financial_account_id } : {}),
      ...(fields.payment_date ? { payment_date: fields.payment_date } : {}),
      ...(fields.payment_method ? { payment_method: fields.payment_method } : {}),
      ...("reference_number" in body ? { reference_number: fields.reference_number ?? null } : {}),
      amount,
      updated_at: at,
    });
    const after = balanceOf(state, bill.bill_id, total);
    bill.updated_at = at;
    log(state, bill.bill_id, "PAYMENT_EDITED", String(before), String(after), at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.post("/financial-records/payments/:id/reverse", (ctx) => {
    const { payment, bill, state } = findPayment(ctx);
    if (payment.status !== "ACTIVE") throw conflict("PAYMENT_ALREADY_REVERSED", "This payment is already reversed.");
    const reason = text(ctx.body?.reversal_reason);
    if (!reason) throw invalid("Enter a reason for reversing.", { reversal_reason: "REQUIRED" });
    if (reason.length > 500) throw invalid("The reason is at most 500 characters.", { reversal_reason: "TOO_LONG" });
    const total = totalOf(bill);
    const before = balanceOf(state, bill.bill_id, total);
    const at = isoNow();
    Object.assign(payment, { status: "REVERSED", reversal_reason: reason, reversed_by: ctx.user.user_id, reversed_at: at, updated_at: at });
    bill.updated_at = at;
    log(state, bill.bill_id, "PAYMENT_REVERSED", String(before), String(balanceOf(state, bill.bill_id, total)), at, ctx.user.user_id);
    return billDetail(ctx.db, bill);
  });

  r.post("/financial-records/attachments", async (ctx) => {
    const file = ctx.form?.get("file");
    if (!(file instanceof Blob)) throw invalid("Choose a file to upload.", { file: "REQUIRED" });
    if (file.size > 10 * 1024 * 1024) throw new DemoError(413, "FILE_TOO_LARGE", "The file is larger than 10 MB.");
    const stored = await storeUpload(ctx.db, file);
    const key = `bills/uploads/${newId()}/${stored.name.replace(/[/\\]/g, "_")}`;
    financeState(ctx.db).attachments[key] = stored.url;
    return { attachment: key, url: stored.url };
  });

  r.get("/financial-records/attachments/url", (ctx) => {
    const key = ctx.query.get("key") ?? "";
    const url = financeState(ctx.db).attachments[key];
    if (!url) throw notFound("Attachment");
    if (ctx.user.role_name === "BRANCH_MANAGER") {
      const owner = financeState(ctx.db).bills.find((b) => b.attachment === key);
      if (owner && owner.branch_id !== ctx.user.branch_id) throw forbidden();
    }
    return { attachment: key, url };
  });
}

function findPayment(ctx: Ctx) {
  const state = financeState(ctx.db);
  const payment = state.payments.find((p) => p.bill_payment_id === ctx.params.id);
  if (!payment) throw notFound("Payment");
  const bill = findBill(ctx, payment.bill_id);
  if (bill.cancelled_at) throw conflict("BILL_CANCELLED", "Cancelled bills can't be paid.");
  return { payment, bill, state };
}

const METHODS = ["CASH", "KHQR", "ABA", "WING", "CARD", "OTHER"];

function readPayment(body: Record<string, unknown>, bill: BillRec, ceiling: number, isCreate: boolean) {
  const out: { financial_account_id?: string; payment_date?: string; payment_method?: string; reference_number?: string | null } = {};
  const has = (key: string) => isCreate || key in body;
  if (has("financial_account_id")) {
    const account = text(body.financial_account_id);
    if (!account) throw invalid("Pick the account that paid.", { financial_account_id: "REQUIRED" });
    out.financial_account_id = account;
  }
  if (has("payment_date")) {
    const day = text(body.payment_date);
    if (!day || !/^\d{4}-\d{2}-\d{2}/.test(day)) throw invalid("Payment date is required.", { payment_date: "REQUIRED" });
    if (day.slice(0, 10) > today()) throw invalid("Payment date can't be in the future.", { payment_date: "FUTURE_DATE" });
    out.payment_date = day.slice(0, 10);
  }
  if (has("amount")) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw invalid("Amount must be more than 0.", { amount: "NOT_POSITIVE" });
    if (roundIn(amount, bill.currency) > ceiling) throw invalid("The amount is more than the balance due.", { amount: "TOO_LARGE" });
  }
  if (has("payment_method")) {
    const method = String(body.payment_method ?? "CASH").toUpperCase();
    out.payment_method = METHODS.includes(method) ? method : "OTHER";
  }
  if ("reference_number" in body) {
    const ref = text(body.reference_number);
    if (ref && ref.length > 50) throw invalid("Reference is at most 50 characters.", { reference_number: "TOO_LONG" });
    out.reference_number = ref;
  }
  return out;
}
