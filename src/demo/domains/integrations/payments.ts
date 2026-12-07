import "server-only";

import type { WebillConnection, WebillInvoicePayment } from "@/lib/types/integrations";
import type { BakongConnection, KhqrChannel } from "@/lib/types/khqr";
import { DemoError, conflict, forbidden, invalid, notFound, paginate } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { isoNow, newId, rng, round2 } from "../../core/util";
import { EXCHANGE_RATE } from "../../seed/core";
import { khqrString, qrSvg } from "./qr";
import { type DemoKhqrPayment, integrationsState, lookupInvoice } from "./state";

/** Bakong KHQR and WeBill365 (integration-service): connections, QR payments of invoices, WeBill365 payment updates. */

const QR_MINUTES = 10;
const BILL_DAYS = 7;
const PAID = new Set(["PAID", "FULLY_PAID"]);
const NOT_PAYABLE = new Set(["VOID", "VOIDED", "CANCELLED", "DRAFT"]);

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can manage integrations.");
};

const webillConnected = (db: DemoDb) => integrationsState(db).webill?.status === "CONNECTED";

function bakongView(db: DemoDb): BakongConnection {
  const b = integrationsState(db).bakong;
  return {
    status: b.status,
    connected: b.status === "CONNECTED",
    account_username: b.account_username,
    account_name: b.account_name,
    merchant_city: b.merchant_city,
    branch_id: b.branch_id,
    platform_token: true,
    client: "http",
    preferred_channel: b.preferred_channel,
    webill_connected: webillConnected(db),
    last_error: b.last_error,
  };
}

/** What an invoice asks to be paid: the sales domain's figures when it has the invoice, a stable sample otherwise */
function invoiceToPay(db: DemoDb, invoiceId: string) {
  const found = lookupInvoice(db, invoiceId);
  if (found?.status && NOT_PAYABLE.has(found.status)) throw conflict("INVOICE_NOT_PAYABLE", "This invoice can't be paid by QR.");
  if (found?.status && PAID.has(found.status)) throw conflict("INVOICE_NOT_PAYABLE", "This invoice is already paid.");
  if (found && found.amount !== null && found.amount <= 0) throw conflict("INVOICE_NOT_PAYABLE", "Nothing is left to pay on this invoice.");
  const r = rng(`invoice-amount:${invoiceId}`);
  const currency = found?.currency ?? "USD";
  const amount = found?.amount ?? (currency === "KHR" ? Math.round(r.float(40, 600) * EXCHANGE_RATE / 100) * 100 : round2(r.float(25, 650)));
  return { amount, currency, reference: found?.number ?? `INV-${invoiceId.slice(0, 6).toUpperCase()}` };
}

function makeQr(db: DemoDb, channel: KhqrChannel, amount: number | null, currency: "USD" | "KHR", reference: string, expiresAt: number) {
  const b = integrationsState(db).bakong;
  const account = channel === "BAKONG" ? (b.account_username ?? "riverside_mart@aclb") : "webill365@cadi";
  const qr_string = khqrString({ account, merchant: b.account_name ?? db.core.business.business_name, city: b.merchant_city ?? "Phnom Penh", amount, currency, reference, expiresAt });
  return { qr_string, qr_svg: qrSvg(qr_string) };
}

function findPayment(db: DemoDb, id: string): DemoKhqrPayment {
  const payment = integrationsState(db).khqrPayments.find((p) => p.khqr_payment_id === id);
  if (!payment) throw notFound("KHQR payment");
  if (payment.status === "PENDING" && payment.expires_at && Date.parse(payment.expires_at) < Date.now()) payment.status = "EXPIRED";
  return payment;
}

const paymentView = (db: DemoDb, p: DemoKhqrPayment) => {
  const { created_at: _created, ...rest } = p;
  void _created;
  return { ...rest, can_use_webill: p.channel === "BAKONG" && p.status === "PENDING" && webillConnected(db) };
};

function webillOverview(db: DemoDb) {
  const state = integrationsState(db);
  return { connection: state.webill, needs_attention_count: state.paymentUpdates.filter((u) => u.process_status === "FAILED").length };
}

function invoicePayment(db: DemoDb, invoiceId: string): WebillInvoicePayment {
  const state = integrationsState(db);
  const connected = webillConnected(db);
  const none: WebillInvoicePayment = { state: "NONE", connected, bill_no: null, deeplink_url: null, bill_expires_at: null, can_retry: false, khqr_svg: null };
  const invoice = lookupInvoice(db, invoiceId);
  const bill = state.webillBills.find((b) => b.invoice_id === invoiceId);
  if (invoice?.status && PAID.has(invoice.status)) return bill ? { ...none, state: "PAID", bill_no: bill.bill_no } : none;
  if (!connected) return none;
  if (bill) {
    return { state: "KHQR", connected, bill_no: bill.bill_no, deeplink_url: null, bill_expires_at: bill.expires_at, can_retry: false, khqr_svg: bill.khqr_svg };
  }
  // With WeBill365 as the QR channel, every sent invoice gets a bill; the panel makes it on opening
  if (state.bakong.preferred_channel === "WEBILL365" && !(invoice?.status && NOT_PAYABLE.has(invoice.status))) {
    return { ...none, state: "NO_KHQR", can_retry: true };
  }
  return none;
}

export function registerPayments(r: Router) {
  // ---- Bakong KHQR ----
  r.get("/integrations/bakong", ({ db }) => bakongView(db));

  r.put("/integrations/bakong/credentials", (ctx) => {
    ownerOnly(ctx);
    const { db, body } = ctx;
    const username = String(body?.account_username ?? "").trim();
    const name = String(body?.account_name ?? "").trim();
    const city = body?.merchant_city ? String(body.merchant_city).trim() : null;
    const branchId = String(body?.branch_id ?? "");
    const fields: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+$/.test(username) || username.length > 32) fields.account_username = "Enter the Bakong account ID, like name@bank.";
    if (!name || name.length > 25) fields.account_name = "Enter the account name (up to 25 characters).";
    if (city && city.length > 15) fields.merchant_city = "Use 15 characters or fewer.";
    if (!db.core.branches.some((b) => b.branch_id === branchId && b.is_active)) fields.branch_id = "Choose an active branch.";
    if (Object.keys(fields).length > 0) throw invalid("Check the highlighted fields.", fields);
    Object.assign(integrationsState(db).bakong, { status: "CONNECTED", account_username: username, account_name: name, merchant_city: city, branch_id: branchId, last_error: null });
    return bakongView(db);
  });

  r.post("/integrations/bakong/disconnect", (ctx) => {
    ownerOnly(ctx);
    const b = integrationsState(ctx.db).bakong;
    b.status = "DISCONNECTED";
    if (b.preferred_channel === "BAKONG" && webillConnected(ctx.db)) b.preferred_channel = "WEBILL365";
    return bakongView(ctx.db);
  });

  r.put("/integrations/bakong/preferences", (ctx) => {
    ownerOnly(ctx);
    const channel = ctx.body?.preferred_channel;
    if (channel !== "BAKONG" && channel !== "WEBILL365") throw invalid("Choose Bakong KHQR or WeBill365.");
    if (channel === "WEBILL365" && !webillConnected(ctx.db)) throw conflict("NO_PAYMENT_CHANNEL", "Connect WeBill365 first.");
    if (channel === "BAKONG" && integrationsState(ctx.db).bakong.status !== "CONNECTED") throw conflict("BAKONG_NOT_CONNECTED", "Connect Bakong KHQR first.");
    integrationsState(ctx.db).bakong.preferred_channel = channel;
    return bakongView(ctx.db);
  });

  r.post("/integrations/khqr-payments", ({ db, body }) => {
    const invoiceId = String(body?.invoice_id ?? "");
    if (!invoiceId) throw invalid("Choose the invoice to pay.");
    const state = integrationsState(db);
    const bakongOn = state.bakong.status === "CONNECTED";
    let channel: KhqrChannel = state.bakong.preferred_channel;
    if (channel === "WEBILL365" && !webillConnected(db)) channel = "BAKONG";
    if (channel === "BAKONG" && !bakongOn) {
      if (!webillConnected(db)) throw conflict("NO_PAYMENT_CHANNEL", "Connect Bakong KHQR or WeBill365 to take QR payments.");
      channel = "WEBILL365";
    }
    const { amount, currency, reference } = invoiceToPay(db, invoiceId);
    // One open code per invoice: a new one replaces the last
    for (const p of state.khqrPayments) if (p.invoice_id === invoiceId && p.status === "PENDING") p.status = "CANCELLED";
    const expiresAt = Date.now() + QR_MINUTES * 60_000;
    const payment: DemoKhqrPayment = {
      khqr_payment_id: newId(),
      invoice_id: invoiceId,
      channel,
      status: "PENDING",
      amount,
      currency,
      ...makeQr(db, channel, amount, currency, reference, expiresAt),
      expires_at: new Date(expiresAt).toISOString(),
      merchant_name: state.bakong.account_name ?? db.core.business.business_name,
      paid_at: null,
      bank_reference: null,
      message: null,
      any_amount: false,
      created_at: isoNow(),
    };
    state.khqrPayments.push(payment);
    return paymentView(db, payment);
  });

  r.get("/integrations/khqr-payments/:id", ({ db, params }) => paymentView(db, findPayment(db, params.id)));

  r.post("/integrations/khqr-payments/:id/cancel", ({ db, params }) => {
    const payment = findPayment(db, params.id);
    if (payment.status !== "PENDING" && payment.status !== "UNCONFIRMED") throw conflict("KHQR_PAYMENT_CLOSED", "This QR code is no longer open.");
    payment.status = "CANCELLED";
    return paymentView(db, payment);
  });

  r.post("/integrations/khqr-payments/:id/use-webill", ({ db, params }) => {
    const payment = findPayment(db, params.id);
    if (payment.status !== "PENDING") throw conflict("KHQR_PAYMENT_CLOSED", "This QR code is no longer open.");
    if (!webillConnected(db)) throw conflict("NO_PAYMENT_CHANNEL", "Connect WeBill365 first.");
    if (payment.channel === "WEBILL365") return paymentView(db, payment);
    const expiresAt = Date.now() + QR_MINUTES * 60_000;
    Object.assign(payment, {
      channel: "WEBILL365",
      ...makeQr(db, "WEBILL365", payment.amount, payment.currency, `INV-${payment.invoice_id.slice(0, 6).toUpperCase()}`, expiresAt),
      expires_at: new Date(expiresAt).toISOString(),
    });
    return paymentView(db, payment);
  });

  // ---- WeBill365 ----
  r.get("/integrations/webill365", ({ db }) => webillOverview(db));

  r.put("/integrations/webill365/credentials", (ctx) => {
    ownerOnly(ctx);
    const { db, body } = ctx;
    const state = integrationsState(db);
    const clientId = String(body?.client_id ?? "").trim();
    const secret = String(body?.client_secret ?? "").trim();
    const branchId = String(body?.branch_id ?? "");
    const usd = body?.parent_account_no_usd ? String(body.parent_account_no_usd).trim() : null;
    const khr = body?.parent_account_no_khr ? String(body.parent_account_no_khr).trim() : null;
    const fields: Record<string, string> = {};
    if (!clientId || clientId.length > 100) fields.client_id = "Enter the account ID.";
    if (!secret && !state.webill?.client_secret_mask) fields.client_secret = "Enter the client secret.";
    if (!db.core.branches.some((b) => b.branch_id === branchId && b.is_active)) fields.branch_id = "Choose an active branch.";
    if ((usd?.length ?? 0) > 50) fields.parent_account_no_usd = "Use 50 characters or fewer.";
    if ((khr?.length ?? 0) > 50) fields.parent_account_no_khr = "Use 50 characters or fewer.";
    if (Object.keys(fields).length > 0) throw invalid("Check the highlighted fields.", fields);
    if (secret.toLowerCase().includes("wrong")) throw new DemoError(400, "WEBILL_CREDENTIALS_REJECTED", "WeBill365 didn't accept this account ID and secret.");
    const connection: WebillConnection = {
      integration_id: state.webill?.integration_id ?? newId(),
      status: "CONNECTED",
      client_id: clientId,
      client_secret_mask: secret ? `••••••••${secret.slice(-4)}` : (state.webill?.client_secret_mask ?? "••••••••"),
      branch_id: branchId,
      parent_account_no_usd: usd,
      parent_account_no_khr: khr,
      connected_at: isoNow(),
      last_error: null,
      last_error_at: null,
    };
    state.webill = connection;
    return connection;
  });

  r.post("/integrations/webill365/disconnect", (ctx) => {
    ownerOnly(ctx);
    const state = integrationsState(ctx.db);
    if (!state.webill) throw conflict("WEBILL_NOT_CONNECTED", "WeBill365 isn't connected.");
    state.webill = { ...state.webill, status: "DISCONNECTED" };
    if (state.bakong.preferred_channel === "WEBILL365") state.bakong.preferred_channel = "BAKONG";
    return state.webill;
  });

  r.get("/integrations/webill365/payment-updates", ({ db, query }) => {
    const status = query.get("status")?.toUpperCase();
    const rows = integrationsState(db)
      .paymentUpdates.filter((u) => !status || status === "ALL" || u.process_status === status)
      .sort((a, b) => b.received_at.localeCompare(a.received_at));
    return paginate(rows, query, { defaultSize: 100 });
  });

  r.post("/integrations/webill365/payment-updates/:id/retry", ({ db, params }) => {
    const update = integrationsState(db).paymentUpdates.find((u) => u.webill_callback_event_id === params.id);
    if (!update) throw notFound("Payment update");
    if (update.process_status !== "FAILED") throw conflict("PAYMENT_UPDATE_NOT_FAILED", "This payment update was already recorded.");
    update.process_status = "PROCESSED";
    update.error_message = null;
    return update;
  });

  r.get("/integrations/webill365/invoices/:id/payment", ({ db, params }) => invoicePayment(db, params.id));

  r.post("/integrations/webill365/invoices/:id/bill", ({ db, params }) => {
    if (!webillConnected(db)) throw conflict("WEBILL_NOT_CONNECTED", "Connect WeBill365 first.");
    const state = integrationsState(db);
    const existing = state.webillBills.find((b) => b.invoice_id === params.id);
    if (!existing) {
      const { amount, currency, reference } = invoiceToPay(db, params.id);
      const expiresAt = Date.now() + BILL_DAYS * 86_400_000;
      const bill_no = `WB${new Date().toISOString().slice(2, 4)}${new Date().toISOString().slice(5, 7)}-${String(rng(params.id).int(100, 999)).padStart(5, "0")}`;
      state.webillBills.push({
        invoice_id: params.id,
        bill_no,
        expires_at: new Date(expiresAt).toISOString(),
        khqr_svg: makeQr(db, "WEBILL365", amount, currency, reference, expiresAt).qr_svg,
        created_at: isoNow(),
      });
    }
    return invoicePayment(db, params.id);
  });
}
