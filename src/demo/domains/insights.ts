import "server-only";

import type { DashboardLayoutData } from "@/lib/api/dashboard-layout";
import { invalid } from "../core/http";
import type { Ctx, Router } from "../core/router";
import { type DemoDb, domainState } from "../core/store";
import { type Budget, budgetNotFound, newBudget, readBudgetBody, seedBudgets, visibleBudgets } from "./insights/budgets";
import {
  type OpenDocument,
  alerts,
  byCategory,
  healthScore,
  incomeSpending,
  kpis,
  payablesReceivables,
  recentTransactions,
  setupProgress,
} from "./insights/dashboard";
import { forecastRevenue, whatIf } from "./insights/forecast";
import { balanceOf, billStatus, financeState, totalOf } from "./finance";
import { invoicePaidOf, invoiceStatusOf, salesState } from "./sales";

/**
 * The dashboard, the revenue forecast, What-if scenarios and target budgets. Every figure is derived from
 * `db.core.monthly`, so the dashboard, the forecast and the budgets agree with each other.
 */

export type InsightsState = {
  /** user_id -> the dashboard layout they saved */
  layouts: Record<string, DashboardLayoutData>;
  budgets: Budget[];
};

export type { Budget, OpenDocument };

export const insightsState = (db: DemoDb) =>
  domainState<InsightsState>(db, "insights", (d) => ({ layouts: {}, budgets: seedBudgets(d) }));

const OPEN_INVOICE = new Set(["SENT", "PARTIALLY_PAID", "OVERDUE"]);
const OPEN_BILL = new Set(["OPEN", "PARTIALLY_PAID", "OVERDUE"]);

/** The open invoices and bills of the sales and finance domains, in USD: what the alerts and the payables/receivables cards count */
function openDocuments(db: DemoDb): OpenDocument[] {
  const rate = db.core.business.exchange_rate;
  const usd = (amount: number, currency: string) => (currency === "KHR" ? Math.round((amount / rate) * 100) / 100 : amount);
  const sales = salesState(db);
  const customers = new Map(db.core.customers.map((c) => [c.customer_id, c.customer_name]));
  const invoices = sales.invoices
    .filter((invoice) => OPEN_INVOICE.has(invoiceStatusOf(sales, invoice)))
    .map((invoice): OpenDocument => ({
      record_id: invoice.invoice_id,
      record_type: "INVOICE",
      number: invoice.invoice_number,
      counterparty: customers.get(invoice.customer_id) ?? "Customer",
      branch_id: invoice.branch_id,
      balance_due: usd(invoice.total_amount - invoicePaidOf(sales, invoice), invoice.currency),
      due_date: invoice.due_date.slice(0, 10),
    }));
  const finance = financeState(db);
  const bills = finance.bills
    .filter((bill) => bill.due_date && OPEN_BILL.has(billStatus(finance, bill)))
    .map((bill): OpenDocument => ({
      record_id: bill.bill_id,
      record_type: "BILL",
      number: bill.bill_number ?? "Bill",
      counterparty: bill.supplier_name,
      branch_id: bill.branch_id,
      balance_due: usd(balanceOf(finance, bill.bill_id, totalOf(bill)), bill.currency),
      due_date: bill.due_date!.slice(0, 10),
    }));
  return [...invoices, ...bills];
}

const scopeOf = (ctx: Ctx) => ctx.branchScope(ctx.query.get("branchId"));

const strings = (v: unknown, field: string): string[] => {
  if (!Array.isArray(v) || v.some((s) => typeof s !== "string") || v.length > 50) throw invalid(`${field} must be a list of card ids.`, { [field]: "invalid" });
  return [...new Set(v as string[])];
};

function findBudget(ctx: Ctx): Budget {
  const found = visibleBudgets(ctx, insightsState(ctx.db).budgets).find((b) => b.target_budget_id === ctx.params.id);
  if (!found) throw budgetNotFound();
  return found;
}

export function register(r: Router) {
  // ---- Dashboard ----
  r.get("/dashboard/setup-progress", setupProgress);
  r.get("/dashboard/kpis", (ctx) => kpis(ctx, scopeOf(ctx)));
  r.get("/dashboard/income-spending", (ctx) => incomeSpending(ctx, scopeOf(ctx)));
  r.get("/dashboard/health-score", (ctx) => healthScore(ctx.db, scopeOf(ctx)));
  r.get("/dashboard/expenses-by-category", (ctx) => byCategory(ctx, scopeOf(ctx), "expense"));
  r.get("/dashboard/income-by-category", (ctx) => byCategory(ctx, scopeOf(ctx), "income"));
  r.get("/dashboard/alerts", (ctx) => alerts(openDocuments(ctx.db), scopeOf(ctx)));
  r.get("/dashboard/payables-receivables", (ctx) => payablesReceivables(openDocuments(ctx.db), scopeOf(ctx)));
  r.get("/dashboard/recent-transactions", (ctx) => recentTransactions(ctx.db, scopeOf(ctx)));

  // ---- The signed-in user's dashboard layout ----
  r.get("/users/me/dashboard-layout", ({ db, user }) => insightsState(db).layouts[user.user_id] ?? null);
  r.put("/users/me/dashboard-layout", ({ db, user, body }) => {
    const layout: DashboardLayoutData = { cards: strings(body?.cards, "cards"), hidden: strings(body?.hidden ?? [], "hidden") };
    insightsState(db).layouts[user.user_id] = layout;
    return layout;
  });
  r.delete("/users/me/dashboard-layout", ({ db, user }) => {
    delete insightsState(db).layouts[user.user_id];
    return null;
  });

  // ---- Forecasting (ai-service) ----
  r.post("/ai/forecast/revenue", forecastRevenue);
  r.post("/ai/forecast/what-if", whatIf);

  // ---- Target budgets ----
  r.get("/businesses/me/target-budgets", (ctx) =>
    [...visibleBudgets(ctx, insightsState(ctx.db).budgets)].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  );
  r.get("/businesses/me/target-budgets/:id", findBudget);
  r.post("/businesses/me/target-budgets", (ctx) => {
    const budget = newBudget(ctx, readBudgetBody(ctx));
    insightsState(ctx.db).budgets.unshift(budget);
    return budget;
  });
  r.put("/businesses/me/target-budgets/:id", (ctx) => {
    const budget = findBudget(ctx);
    Object.assign(budget, readBudgetBody(ctx));
    return budget;
  });
  r.delete("/businesses/me/target-budgets/:id", (ctx) => {
    const budget = findBudget(ctx);
    const state = insightsState(ctx.db);
    state.budgets = state.budgets.filter((b) => b !== budget);
    return null;
  });
}
