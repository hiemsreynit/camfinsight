import "server-only";

import type { DemoDb } from "../../core/store";
import { monthKey, rng, round2 } from "../../core/util";
import { BRANCH, type DemoItem } from "../../seed/core";

/**
 * Figures the advisor and the monthly reports both read, all derived from `db.core.monthly` so the two agree with
 * each other and with the dashboard.
 */

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthLong = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const monthShort = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1].slice(0, 3)} ${month.slice(0, 4)}`;
export const monthNameOnly = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1];
export const monthIndexOf = (name: string) => MONTH_NAMES.findIndex((m) => m.toLowerCase() === name.toLowerCase());

export function shiftMonth(month: string, delta: number): string {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const usdWhole = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

export function percentChange(now: number, before: number): number | null {
  if (!before) return null;
  return Math.round(((now - before) / Math.abs(before)) * 1000) / 10;
}

/** Branches a scope covers: one branch, or every active one. */
export function scopeBranches(db: DemoDb, branchId: string | null): string[] {
  const active = db.core.branches.filter((b) => b.is_active).map((b) => b.branch_id);
  return branchId ? active.filter((id) => id === branchId) : active;
}

export const branchName = (db: DemoDb, branchId: string) => db.core.branches.find((b) => b.branch_id === branchId)?.branch_name ?? "Branch";

/** The months that have figures, oldest first. */
export const knownMonths = (db: DemoDb) => [...new Set(db.core.monthly.map((m) => m.month))].sort();

export type Totals = { month: string; income: number; expense: number; profit: number };

export function totals(db: DemoDb, month: string, branchId: string | null): Totals | null {
  const ids = scopeBranches(db, branchId);
  const rows = db.core.monthly.filter((m) => m.month === month && ids.includes(m.branch_id));
  if (rows.length === 0) return null;
  const income = round2(rows.reduce((s, r) => s + r.income, 0));
  const expense = round2(rows.reduce((s, r) => s + r.expense, 0));
  return { month, income, expense, profit: round2(income - expense) };
}

export const marginOf = (t: Pick<Totals, "income" | "profit">) => (t.income ? Math.round((t.profit / t.income) * 1000) / 10 : 0);

const EXPENSE_SHARES: [string, number][] = [
  ["Inventory purchases", 0.52],
  ["Salaries", 0.17],
  ["Rent", 0.11],
  ["Utilities", 0.06],
  ["Transport", 0.04],
  ["Marketing", 0.03],
  ["Store supplies", 0.03],
  ["Maintenance", 0.025],
  ["Bank fees", 0.015],
];

/** One branch's spending in a month split by category (sums to the month's expense). */
function branchExpenses(db: DemoDb, month: string, branchId: string): Map<string, number> {
  const out = new Map<string, number>();
  const row = db.core.monthly.find((m) => m.month === month && m.branch_id === branchId);
  if (!row) return out;
  const r = rng(`expenses:${month}:${branchId}`);
  // Last month the hot season pushed electricity up, so "why did expenses rise" has a clear answer
  const hot = month === monthKey(1);
  const weights = EXPENSE_SHARES.map(([name, share]) => {
    let w = share * r.float(0.88, 1.12);
    if (hot && name === "Utilities") w *= 1.45;
    if (hot && name === "Transport") w *= 1.2;
    return [name, w] as const;
  });
  const sum = weights.reduce((s, [, w]) => s + w, 0);
  let left = row.expense;
  weights.forEach(([name, w], i) => {
    const amount = i === weights.length - 1 ? round2(left) : round2((row.expense * w) / sum);
    left -= amount;
    out.set(name, amount);
  });
  return out;
}

export type CategoryAmount = { category_name: string; amount: number; percentage_of_total: number };

export function expensesByCategory(db: DemoDb, month: string, branchId: string | null): CategoryAmount[] {
  const merged = new Map<string, number>();
  for (const id of scopeBranches(db, branchId)) {
    for (const [name, amount] of branchExpenses(db, month, id)) merged.set(name, round2((merged.get(name) ?? 0) + amount));
  }
  const total = [...merged.values()].reduce((s, v) => s + v, 0);
  return [...merged.entries()]
    .map(([category_name, amount]) => ({ category_name, amount, percentage_of_total: total ? Math.round((amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export type ItemSales = { item_id: string; item_name: string; quantity_sold: number; total_sales: number };

const popularity = (item: DemoItem) => rng(`popularity:${item.sku}`).float(0.4, 1.6);

/** The best sellers of a month: about 70% of the income spread over the active items by popularity. */
export function topItems(db: DemoDb, month: string, branchId: string | null, count = 5): ItemSales[] {
  const t = totals(db, month, branchId);
  if (!t) return [];
  const active = db.core.items.filter((i) => i.is_active);
  const r = rng(`top-items:${month}:${branchId ?? "all"}`);
  const weights = active.map((item) => ({ item, w: popularity(item) * Math.sqrt(item.selling_price) * r.float(0.85, 1.15) }));
  const sum = weights.reduce((s, x) => s + x.w, 0);
  return weights
    .map(({ item, w }) => {
      const total_sales = round2((t.income * 0.7 * w) / sum);
      return { item_id: item.item_id, item_name: item.item_name, quantity_sold: Math.round(total_sales / item.selling_price), total_sales };
    })
    .sort((a, b) => b.total_sales - a.total_sales)
    .slice(0, count);
}

const OPENING_CASH: Record<string, number> = { [BRANCH.phnomPenh]: 9200, [BRANCH.siemReap]: 5600, [BRANCH.kampot]: 3800 };

export type CashFlow = { month: string; opening: number; inflows: number; outflows: number; closing: number };

/** Cash in and out by month, chained from the oldest month: some sales are on credit, some bills paid late. */
export function cashFlow(db: DemoDb, month: string, branchId: string | null): CashFlow | null {
  const ids = scopeBranches(db, branchId);
  let opening = ids.reduce((s, id) => s + (OPENING_CASH[id] ?? 2500), 0);
  for (const m of knownMonths(db)) {
    const t = totals(db, m, branchId);
    if (!t) continue;
    const r = rng(`cash:${m}:${branchId ?? "all"}`);
    const inflows = round2(t.income * r.float(0.95, 0.99));
    const outflows = round2(t.expense * r.float(0.98, 1.03));
    const closing = round2(opening + inflows - outflows);
    if (m === month) return { month, opening: round2(opening), inflows, outflows, closing };
    opening = closing;
  }
  return null;
}

export type OpenAmounts = { receivables: number; receivables_overdue: number; payables: number; payables_overdue: number };

export function openAmounts(db: DemoDb, month: string, branchId: string | null): OpenAmounts {
  const t = totals(db, month, branchId);
  if (!t) return { receivables: 0, receivables_overdue: 0, payables: 0, payables_overdue: 0 };
  const r = rng(`open:${month}:${branchId ?? "all"}`);
  const receivables = round2(t.income * r.float(0.05, 0.08));
  const payables = round2(t.expense * r.float(0.07, 0.11));
  return {
    receivables,
    receivables_overdue: round2(receivables * r.float(0.25, 0.4)),
    payables,
    payables_overdue: round2(payables * r.float(0.1, 0.25)),
  };
}

export type DailyPoint = { day: number; revenue: number; expenses: number };

/** The month's income and spending by day: busier weekends, rent on the 1st and salaries at month end. */
export function dailyPoints(db: DemoDb, month: string, branchId: string | null): DailyPoint[] {
  const t = totals(db, month, branchId);
  if (!t) return [];
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const isCurrent = month === monthKey(0);
  const days = isCurrent ? Math.max(1, Math.min(daysInMonth, new Date().getUTCDate())) : daysInMonth;
  const r = rng(`daily:${month}:${branchId ?? "all"}`);
  const incomeW: number[] = [];
  const expenseW: number[] = [];
  for (let d = 1; d <= days; d++) {
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    incomeW.push((weekday === 0 || weekday === 6 ? 1.3 : 1) * r.float(0.8, 1.2));
    expenseW.push(d === 1 ? 6 : d === days && !isCurrent ? 8 : r.float(0.4, 1.4));
  }
  const spread = (total: number, w: number[]) => {
    const sum = w.reduce((s, x) => s + x, 0);
    let left = total;
    return w.map((x, i) => {
      const v = i === w.length - 1 ? round2(left) : round2((total * x) / sum);
      left -= v;
      return v;
    });
  };
  const inc = spread(t.income, incomeW);
  const exp = spread(t.expense, expenseW);
  return inc.map((revenue, i) => ({ day: i + 1, revenue, expenses: exp[i] }));
}

export type LowStock = { item_name: string; branch_id: string; on_hand: number; minimum_stock: number };

export function lowStock(db: DemoDb, branchId: string | null): LowStock[] {
  const ids = scopeBranches(db, branchId);
  const out: LowStock[] = [];
  for (const item of db.core.items) {
    if (!item.is_active || item.minimum_stock === null) continue;
    for (const id of ids) {
      const qty = item.stock[id];
      if (qty !== undefined && qty < item.minimum_stock) out.push({ item_name: item.item_name, branch_id: id, on_hand: qty, minimum_stock: item.minimum_stock });
    }
  }
  return out.sort((a, b) => a.on_hand / a.minimum_stock - b.on_hand / b.minimum_stock);
}
