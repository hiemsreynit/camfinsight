import "server-only";

import { conflict, invalid } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { isoNow, newId } from "../../core/util";
import type { DemoCustomer } from "../../seed/core";
import { invoiceRow, paymentRow } from "./invoices";
import { findCustomer, log, salesState, userName } from "./state";

const PHONE_CHARS = /^[0-9 +\-()]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digits = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "");
const lower = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();

type CustomerBody = { customer_name?: string; phone_number?: string | null; email?: string | null; address?: string | null; force?: boolean };

function readCustomer(body: CustomerBody) {
  const name = (body?.customer_name ?? "").trim();
  if (!name) throw invalid("Enter the customer's name.", { customer_name: "Enter a name." });
  if (name.length > 100) throw invalid("The name is too long.", { customer_name: "Use 100 characters or fewer." });
  const phone = (body.phone_number ?? "").trim() || null;
  if (phone && (phone.length > 20 || !PHONE_CHARS.test(phone))) throw invalid("Check the phone number.", { phone_number: "Use digits, spaces, +, - and brackets (up to 20)." });
  const email = (body.email ?? "").trim() || null;
  if (email && (email.length > 50 || !EMAIL.test(email))) throw invalid("Check the email address.", { email: "Enter a valid email (up to 50 characters)." });
  return { customer_name: name, phone_number: phone, email, address: (body.address ?? "").trim() || null };
}

function duplicateOf(customers: DemoCustomer[], phone: string | null, email: string | null, exceptId?: string | null) {
  const others = customers.filter((c) => c.customer_id !== exceptId && !c.anonymized_at);
  if (phone && digits(phone)) {
    const found = others.find((c) => digits(c.phone_number) === digits(phone));
    if (found) return { customer: found, field: "phone_number" as const };
  }
  if (email) {
    const found = others.find((c) => lower(c.email) === lower(email));
    if (found) return { customer: found, field: "email" as const };
  }
  return null;
}

/** The customer's invoices and payments a user may see (a manager: their branch's) */
const inScope = (ctx: Ctx, branchId: string) => ctx.user.role_name !== "BRANCH_MANAGER" || branchId === ctx.user.branch_id;

export function registerCustomers(r: Router) {
  r.get("/sales/customers", ({ db, query }) => {
    const status = query.get("status");
    const term = (query.get("search") ?? "").trim().toLowerCase();
    return db.core.customers
      .filter((c) => (status === "ACTIVE" ? c.is_active : status === "INACTIVE" ? !c.is_active : true))
      .filter((c) => !term || [c.customer_name, c.phone_number, c.email].some((v) => (v ?? "").toLowerCase().includes(term)))
      .sort((a, b) => a.customer_name.localeCompare(b.customer_name));
  });

  r.get("/sales/customers/check-duplicate", ({ db, query }) => {
    const match = duplicateOf(db.core.customers, query.get("phone_number"), query.get("email"), query.get("exclude_customer_id"));
    return { is_duplicate: Boolean(match), matched_field: match?.field ?? null, existing_customer: match?.customer ?? null };
  });

  r.post("/sales/customers", (ctx) => {
    const body = (ctx.body ?? {}) as CustomerBody;
    const values = readCustomer(body);
    const force = body.force === true || ctx.query.get("force") === "true";
    const match = duplicateOf(ctx.db.core.customers, values.phone_number, values.email);
    if (match && !force) throw conflict("DUPLICATE_CUSTOMER", `${match.customer.customer_name} already has this ${match.field === "email" ? "email address" : "phone number"}.`);
    const at = isoNow();
    const customer: DemoCustomer = { customer_id: newId(), ...values, is_active: true, webill_account_no: null, business_id: ctx.db.core.business.business_id, anonymized_at: null, created_at: at, updated_at: at };
    ctx.db.core.customers.push(customer);
    log(salesState(ctx.db), { record_type: "customers", record_id: customer.customer_id, action: "CREATED", previous_value: null, new_value: JSON.stringify(values), user_id: ctx.user.user_id });
    return customer;
  });

  r.get("/sales/customers/:id", ({ db, params }) => findCustomer(db, params.id));

  r.put("/sales/customers/:id", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    if (customer.anonymized_at) throw conflict("CUSTOMER_ANONYMIZED", "This customer was deleted and can't be edited.");
    const values = readCustomer((ctx.body ?? {}) as CustomerBody);
    const before = { customer_name: customer.customer_name, phone_number: customer.phone_number, email: customer.email, address: customer.address };
    Object.assign(customer, values, { updated_at: isoNow() });
    log(salesState(ctx.db), { record_type: "customers", record_id: customer.customer_id, action: "UPDATED", previous_value: JSON.stringify(before), new_value: JSON.stringify(values), user_id: ctx.user.user_id });
    return customer;
  });

  r.patch("/sales/customers/:id/status", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    const isActive = ctx.body?.is_active;
    if (typeof isActive !== "boolean") throw invalid("Say whether the customer is active.", { is_active: "Required." });
    if (customer.is_active !== isActive) {
      customer.is_active = isActive;
      customer.updated_at = isoNow();
      log(salesState(ctx.db), { record_type: "customers", record_id: customer.customer_id, action: isActive ? "ACTIVATED" : "DEACTIVATED", previous_value: JSON.stringify({ is_active: !isActive }), new_value: JSON.stringify({ is_active: isActive }), user_id: ctx.user.user_id });
    }
    return customer;
  });

  r.delete("/sales/customers/:id", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    if (salesState(ctx.db).invoices.some((i) => i.customer_id === customer.customer_id)) {
      throw conflict("CUSTOMER_HAS_INVOICES", "This customer has invoices, so they can't be deleted. Deactivate them instead.");
    }
    ctx.db.core.customers = ctx.db.core.customers.filter((c) => c !== customer);
    return { success: true };
  });

  r.get("/sales/customers/:id/invoices", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    const state = salesState(ctx.db);
    return state.invoices
      .filter((i) => i.customer_id === customer.customer_id && inScope(ctx, i.branch_id))
      .sort((a, b) => b.invoice_date.localeCompare(a.invoice_date))
      .map((i) => ({ ...invoiceRow(ctx.db, state, i), subtotal: i.subtotal, discount_amount: i.discount_amount, tax_amount: i.tax_amount, payment_type: i.payment_type, created_at: i.created_at, updated_at: i.updated_at }));
  });

  r.get("/sales/customers/:id/payments", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    const state = salesState(ctx.db);
    return state.payments
      .filter((p) => p.customer_id === customer.customer_id && inScope(ctx, p.branch_id))
      .sort((a, b) => b.payment_date.localeCompare(a.payment_date))
      .map((p) => ({ ...paymentRow(ctx.db, state, p), payment_type: "RECEIVED", created_by_user_id: p.created_by_user_id }));
  });

  r.get("/sales/customers/:id/activity", (ctx) => {
    const customer = findCustomer(ctx.db, ctx.params.id);
    const state = salesState(ctx.db);
    const invoices = new Map(state.invoices.filter((i) => i.customer_id === customer.customer_id && inScope(ctx, i.branch_id)).map((i) => [i.invoice_id, i]));
    const describe = (action: string, number: string | null) => {
      const what = number ? `Invoice ${number}` : "Customer";
      const verbs: Record<string, string> = {
        CREATED: number ? "created" : "added",
        UPDATED: "edited",
        SENT: "sent",
        REMINDER: "reminder sent",
        PAYMENT_RECORDED: "payment recorded",
        PAYMENT_REVERSED: "payment reversed",
        CANCELLED: "cancelled",
        RECEIPT_REQUESTED: "receipt sent",
        OVERPAYMENT_REFUNDED: "overpayment refunded",
        ACTIVATED: "reactivated",
        DEACTIVATED: "deactivated",
      };
      return `${what} ${verbs[action] ?? action.toLowerCase().replace(/_/g, " ")}`;
    };
    return state.logs
      .filter((l) => (l.record_type === "customers" && l.record_id === customer.customer_id) || (l.record_type === "invoices" && invoices.has(l.record_id)))
      .sort((a, b) => b.change_at.localeCompare(a.change_at))
      .map((l) => ({
        activity_id: l.change_log_id,
        change_log_id: l.change_log_id,
        action: l.action,
        record_type: l.record_type,
        record_id: l.record_id,
        description: describe(l.action, l.record_type === "invoices" ? (invoices.get(l.record_id)?.invoice_number ?? null) : null),
        previous_value: l.previous_value,
        new_value: l.new_value,
        created_at: l.change_at,
        change_at: l.change_at,
        user_id: l.user_id,
        user_name: userName(ctx.db, l.user_id),
      }));
  });
}
