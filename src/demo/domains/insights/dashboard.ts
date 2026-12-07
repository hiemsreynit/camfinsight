import "server-only";

import type {
  DashboardAlertGroup,
  DashboardAlertRow,
  DashboardAlertsData,
  DashboardChartPoint,
  DashboardExpensesByCategoryData,
  DashboardHealthScoreData,
  DashboardIncomeSpendingData,
  DashboardKpisData,
  DashboardPayableReceivableCard,
  DashboardPayablesReceivablesData,
  DashboardRecentTransaction,
  IncomeSpendingRange,
} from "@/lib/api/dashboard";
import { forbidden, invalid } from "../../core/http";
import type { Ctx } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { daysAgo, monthKey, rng, round2, stableId } from "../../core/util";
import { ACCOUNT as BANK } from "../banking/state";
import { BRANCH, EXCHANGE_RATE, FIN_CATEGORY } from "../../seed/core";
import { addDays, daysBetween, daysBetweenFigures, monthDays, monthTotal, months, previousMonth, today } from "./model";

// ---- Open invoices and bills (what the alerts and the payables/receivables cards count) -----------------------------

export type OpenDocument = {
  record_id: string;
  record_type: "INVOICE" | "BILL";
  number: string;
  counterparty: string;
  branch_id: string;
  balance_due: number;
  /** `YYYY-MM-DD` */
  due_date: string;
};

const inScope = (scope: string | null) => (d: { branch_id: string }) => !scope || d.branch_id === scope;

const alertRow = (d: OpenDocument, days: number): DashboardAlertRow => ({
  record_id: d.record_id,
  record_type: d.record_type,
  counterparty: d.counterparty,
  number: d.number,
  balance_due: d.balance_due,
  days,
});

const group = (rows: DashboardAlertRow[], limit = 5): DashboardAlertGroup => ({ count: rows.length, rows: rows.slice(0, limit) });

export function alerts(docs: OpenDocument[], scope: string | null): DashboardAlertsData {
  const t = today();
  const scoped = docs.filter(inScope(scope));
  const overdue = (type: OpenDocument["record_type"]) =>
    scoped
      .filter((d) => d.record_type === type && d.due_date < t)
      .map((d) => alertRow(d, daysBetween(d.due_date, t)))
      .sort((a, b) => b.days - a.days);
  const upcoming = scoped
    .filter((d) => d.record_type === "INVOICE" && d.due_date >= t && daysBetween(t, d.due_date) <= 14)
    .map((d) => alertRow(d, daysBetween(t, d.due_date)))
    .sort((a, b) => a.days - b.days);
  return { overdue_invoices: group(overdue("INVOICE")), overdue_bills: group(overdue("BILL")), upcoming_invoices: group(upcoming) };
}

function card(docs: OpenDocument[]): DashboardPayableReceivableCard {
  const t = today();
  const overdue = docs.filter((d) => d.due_date < t);
  const soon = docs.filter((d) => d.due_date >= t && daysBetween(t, d.due_date) <= 7);
  const sum = (rows: OpenDocument[]) => round2(rows.reduce((s, d) => s + d.balance_due, 0));
  return { outstanding: sum(docs), open_count: docs.length, overdue: sum(overdue), overdue_count: overdue.length, due_next7_days: sum(soon) };
}

export function payablesReceivables(docs: OpenDocument[], scope: string | null): DashboardPayablesReceivablesData {
  const scoped = docs.filter(inScope(scope));
  return {
    payables: card(scoped.filter((d) => d.record_type === "BILL")),
    receivables: card(scoped.filter((d) => d.record_type === "INVOICE")),
  };
}

// ---- Figures from db.core.monthly ---------------------------------------------------------------------------------

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

const pct = (now: number, before: number) => (before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null);

/** The current month is only part-way through: compare it with the same share of the month before */
const partial = () => Math.min(1, Number(today().slice(8, 10)) / 30);

function readMonth(ctx: Ctx): string {
  const month = ctx.query.get("month");
  if (!month) return monthKey(0);
  if (!MONTH.test(month)) throw invalid("month must be YYYY-MM.", { month: "invalid" });
  return month;
}

export function kpis(ctx: Ctx, scope: string | null): DashboardKpisData {
  const { db } = ctx;
  if (ctx.query.get("allTime") === "true") {
    const all = months(db).map((m) => monthTotal(db, scope, m));
    const revenue = round2(all.reduce((s, m) => s + m.income, 0));
    const expenses = round2(all.reduce((s, m) => s + m.expense, 0));
    const net = round2(revenue - expenses);
    return {
      month: monthKey(0),
      revenue,
      revenue_change_percent: null,
      expenses,
      expenses_change_percent: null,
      net_profit: net,
      net_profit_change_percent: null,
      margin_percent: revenue ? Math.round((net / revenue) * 1000) / 10 : null,
      all_time: true,
    };
  }
  const month = readMonth(ctx);
  const now = monthTotal(db, scope, month);
  const raw = monthTotal(db, scope, previousMonth(month));
  const share = month === monthKey(0) ? partial() : 1;
  const before = { income: raw.income * share, expense: raw.expense * share };
  const net = round2(now.income - now.expense);
  return {
    month,
    revenue: now.income,
    revenue_change_percent: pct(now.income, before.income),
    expenses: now.expense,
    expenses_change_percent: pct(now.expense, before.expense),
    net_profit: net,
    net_profit_change_percent: pct(net, before.income - before.expense),
    margin_percent: now.income ? Math.round((net / now.income) * 1000) / 10 : null,
  };
}

const RANGES: IncomeSpendingRange[] = ["LAST_30_DAYS", "LAST_6_MONTHS", "LAST_12_MONTHS", "ALL_TIME"];

export function incomeSpending(ctx: Ctx, scope: string | null): DashboardIncomeSpendingData {
  const { db } = ctx;
  const point = (period: string, income: number, spending: number): DashboardChartPoint => ({
    period,
    income: round2(income),
    spending: round2(spending),
    net: round2(income - spending),
  });
  const month = ctx.query.get("month");
  if (month) {
    if (!MONTH.test(month)) throw invalid("month must be YYYY-MM.", { month: "invalid" });
    return { range: "MONTH", points: monthDays(db, scope, month).map((d) => point(d.date, d.income, d.expense)) };
  }
  const range = (ctx.query.get("range") ?? "LAST_30_DAYS") as IncomeSpendingRange;
  if (!RANGES.includes(range)) throw invalid("Unknown range.", { range: "invalid" });
  if (range === "LAST_30_DAYS") {
    const t = today();
    return { range, points: daysBetweenFigures(db, scope, addDays(t, -29), t).map((d) => point(d.date, d.income, d.expense)) };
  }
  const all = months(db);
  const take = range === "LAST_6_MONTHS" ? 6 : range === "LAST_12_MONTHS" ? 12 : all.length;
  return {
    range,
    points: all.slice(-take).map((m) => {
      const total = monthTotal(db, scope, m);
      return point(`${m}-01`, total.income, total.expense);
    }),
  };
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Four weighted parts over the last complete months: margin, growth, spending control and steadiness */
export function healthScore(db: DemoDb, scope: string | null): DashboardHealthScoreData {
  const complete = months(db).filter((m) => m < monthKey(0)).map((m) => monthTotal(db, scope, m));
  if (complete.length < 3) return { score: null, band: null, components: [] };
  const last3 = complete.slice(-3);
  const prev3 = complete.slice(-6, -3);
  const inc = last3.reduce((s, m) => s + m.income, 0);
  const exp = last3.reduce((s, m) => s + m.expense, 0);
  const prevInc = prev3.reduce((s, m) => s + m.income, 0);
  const margin = inc ? ((inc - exp) / inc) * 100 : 0;
  const growth = prevInc ? ((inc - prevInc) / prevInc) * 100 : 0;
  const ratio = inc ? (exp / inc) * 100 : 100;
  const profitable = complete.slice(-6).filter((m) => m.income > m.expense).length;
  const components = [
    { name: "Profit margin", weight: 35, points: 35 * clamp01(margin / 25), metric: Math.round(margin * 10) / 10 },
    { name: "Revenue growth", weight: 25, points: 25 * clamp01((growth + 5) / 15), metric: Math.round(growth * 10) / 10 },
    { name: "Expense ratio", weight: 20, points: 20 * clamp01((95 - ratio) / 25), metric: Math.round(ratio * 10) / 10 },
    { name: "Profitable months", weight: 20, points: (20 * profitable) / Math.min(6, complete.length), metric: profitable },
  ].map((c) => ({ ...c, points: Math.round(c.points * 10) / 10 }));
  const score = Math.round(components.reduce((s, c) => s + c.points, 0));
  return { score, band: score < 40 ? "POOR" : score < 70 ? "FAIR" : "GOOD", components };
}

const EXPENSE_SHARES: [id: string, name: string, share: number][] = [
  [FIN_CATEGORY.inventory, "Inventory purchases", 0.52],
  [FIN_CATEGORY.salaries, "Salaries", 0.18],
  [FIN_CATEGORY.rent, "Rent", 0.1],
  [FIN_CATEGORY.utilities, "Utilities", 0.06],
  [FIN_CATEGORY.transport, "Transport", 0.04],
  [FIN_CATEGORY.marketing, "Marketing", 0.03],
  [FIN_CATEGORY.supplies, "Store supplies", 0.03],
  [FIN_CATEGORY.maintenance, "Maintenance", 0.02],
  [FIN_CATEGORY.bankFees, "Bank fees", 0.02],
];

const INCOME_SHARES: [id: string, name: string, share: number][] = [
  [FIN_CATEGORY.sales, "Sales", 0.92],
  [FIN_CATEGORY.delivery, "Delivery fees", 0.05],
  [FIN_CATEGORY.otherIncome, "Other income", 0.03],
];

function breakdown(month: string, total: number, shares: [string, string, number][], seed: string): DashboardExpensesByCategoryData {
  const r = rng(seed);
  const weights = shares.map(([, , share]) => share * r.float(0.85, 1.15));
  const sum = weights.reduce((s, w) => s + w, 0);
  const amounts = weights.map((w) => round2((total * w) / sum));
  if (amounts.length) amounts[0] = round2(amounts[0] + total - amounts.reduce((s, a) => s + a, 0));
  return {
    month,
    total: round2(total),
    categories: shares
      .map(([id, name], i) => ({
        business_category_id: id,
        category_name: name,
        amount: amounts[i],
        percentage: total ? Math.round((amounts[i] / total) * 1000) / 10 : 0,
      }))
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount),
  };
}

export function byCategory(ctx: Ctx, scope: string | null, kind: "income" | "expense"): DashboardExpensesByCategoryData {
  const { db } = ctx;
  const allTime = ctx.query.get("allTime") === "true";
  const month = allTime ? monthKey(0) : readMonth(ctx);
  const list = allTime ? months(db) : [month];
  const total = list.reduce((s, m) => s + monthTotal(db, scope, m)[kind], 0);
  return breakdown(month, total, kind === "income" ? INCOME_SHARES : EXPENSE_SHARES, `insights-${kind}:${allTime ? "all" : month}:${scope ?? "all"}`);
}

// ---- Recent transactions: the last days of the daily figures, as the bank lines they came from ----------------------

const ACCOUNTS: Record<string, { id: string; name: string; currency: "USD" | "KHR" }> = {
  [BRANCH.phnomPenh]: { id: BANK.operating, name: "Mekong Trade Bank · Operating", currency: "USD" },
  [BRANCH.siemReap]: { id: BANK.wallet, name: "KHQR Wallet · Siem Reap", currency: "USD" },
  [BRANCH.kampot]: { id: BANK.tillKpKhr, name: "Kampot till", currency: "KHR" },
};
const MAIN_ACCOUNT = ACCOUNTS[BRANCH.phnomPenh];

const EXPENSE_LINES: [category: string, name: string, description: string, counterparty: string | null][] = [
  [FIN_CATEGORY.inventory, "Inventory purchases", "Restock: drinks and water", "Mekong Beverage Distributors"],
  [FIN_CATEGORY.inventory, "Inventory purchases", "Restock: rice and dry goods", "Angkor Rice Trading"],
  [FIN_CATEGORY.utilities, "Utilities", "Electricity bill", "Provincial power utility"],
  [FIN_CATEGORY.transport, "Transport", "Delivery tuk-tuk fuel", null],
  [FIN_CATEGORY.supplies, "Store supplies", "Shopping bags and receipt rolls", "Phnom Penh Packaging Works"],
  [FIN_CATEGORY.inventory, "Inventory purchases", "Restock: snacks", "Tonle Sap Snacks Co."],
  [FIN_CATEGORY.maintenance, "Maintenance", "Freezer repair", null],
  [FIN_CATEGORY.uncategorised, "Uncategorised", "Card payment 4471", null],
];

export function recentTransactions(db: DemoDb, scope: string | null, limit = 10): DashboardRecentTransaction[] {
  const t = today();
  const from = addDays(t, -6);
  const branches = scope ? [scope] : Object.keys(ACCOUNTS).filter((b) => db.core.monthly.some((m) => m.branch_id === b));
  const rows: DashboardRecentTransaction[] = [];
  for (const branch of branches) {
    const name = db.core.branches.find((b) => b.branch_id === branch)?.branch_name ?? "Branch";
    const account = ACCOUNTS[branch] ?? MAIN_ACCOUNT;
    for (const day of daysBetweenFigures(db, branch, from, t)) {
      const ago = daysBetween(day.date, t);
      if (day.income > 0) {
        const khr = account.currency === "KHR";
        rows.push({
          transaction_id: stableId(`dash-tx:${branch}:${day.date}:sales`),
          transaction_date: daysAgo(ago, 20, 15),
          description: `Daily sales deposit – ${name}`,
          counterparty_name: null,
          transaction_type: "INCOME",
          original_amount: khr ? Math.round((day.income * EXCHANGE_RATE) / 100) * 100 : day.income,
          original_currency: account.currency,
          usd_equivalent: day.income,
          business_category_id: FIN_CATEGORY.sales,
          category_name: "Sales",
          is_uncategorized: false,
          financial_account_id: account.id,
          account_name: account.name,
        });
      }
      if (day.expense > 0) {
        const r = rng(`dash-tx:${branch}:${day.date}`);
        // The month's lumps (see model.ts): rent on the 1st, salaries on the last day
        const dayOfMonth = Number(day.date.slice(8, 10));
        const lastDay = addDays(day.date, 1).slice(8, 10) === "01";
        const [category, categoryName, description, counterparty] =
          dayOfMonth === 1
            ? [FIN_CATEGORY.rent, "Rent", "Monthly shop rent", "Riverside Property Rentals"]
            : lastDay
              ? [FIN_CATEGORY.salaries, "Salaries", "Staff salaries", null]
              : r.pick(EXPENSE_LINES);
        const uncategorised = category === FIN_CATEGORY.uncategorised;
        rows.push({
          transaction_id: stableId(`dash-tx:${branch}:${day.date}:expense`),
          transaction_date: daysAgo(ago, 11, 30),
          description: `${description} – ${name}`,
          counterparty_name: counterparty,
          transaction_type: "EXPENSE",
          original_amount: day.expense,
          original_currency: "USD",
          usd_equivalent: day.expense,
          business_category_id: uncategorised ? null : category,
          category_name: uncategorised ? null : categoryName,
          is_uncategorized: uncategorised,
          financial_account_id: MAIN_ACCOUNT.id,
          account_name: MAIN_ACCOUNT.name,
        });
      }
    }
  }
  return rows
    .sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || a.transaction_id.localeCompare(b.transaction_id))
    .slice(0, limit);
}

export function setupProgress(ctx: Ctx) {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner has a setup checklist.");
  return { account_added: true, statement_imported: true, items_added: true, reconciliation_signed_off: true, steps_done: 4 };
}
