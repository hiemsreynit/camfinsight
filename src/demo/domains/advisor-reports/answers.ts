import "server-only";

import type { BackendHighlight, BackendModelResponse } from "@/lib/api/advisor";
import type { ChatStatus } from "@/lib/types/ai-chat";
import type { DemoDb } from "../../core/store";
import { dateAgo, monthKey, rng, round2 } from "../../core/util";
import {
  branchName,
  cashFlow,
  expensesByCategory,
  knownMonths,
  lowStock,
  marginOf,
  monthIndexOf,
  monthLong,
  monthNameOnly,
  monthShort,
  openAmounts,
  pct,
  percentChange,
  scopeBranches,
  shiftMonth,
  topItems,
  totals,
  usd,
  type Totals,
} from "./figures";

/**
 * The demo copilot: no model, but answers picked by keywords and filled with the sandbox's own figures, in the shape
 * the AI service returns (`BackendModelResponse`), so the cards, charts and tables of the advisor all show.
 */

export type Answer = { status: ChatStatus; model_response: BackendModelResponse };

export type Question = {
  message: string;
  branchId: string | null;
  language?: "en" | "km";
  role: string;
};

type Intent = "lowStock" | "overdue" | "payables" | "branches" | "topItems" | "forecast" | "cash" | "expenses" | "margin" | "profit" | "revenue" | "help";

const OFF_TOPIC =
  /\b(weather|joke|poem|song|lyrics|recipe|how to cook|movie|film|football|soccer|politic\w*|election|president|prime minister|bitcoin|crypto\w*|horoscope|girlfriend|boyfriend|capital of|essay|story about|homework|write (me )?(some |a )?code|python|javascript|translate this|world cup|celebrity)\b/i;
const FINANCE = /revenue|sales|income|expense|spend|spent|cost|profit|margin|cash|invoice|bill|stock|inventory|branch|forecast|item|product|owe|payable|receivable|money|earn/i;

function intentOf(text: string): Intent {
  const q = text.toLowerCase();
  if (/stock|inventory|running low|reorder|restock|out of/.test(q)) return "lowStock";
  if (/overdue|invoice|receivable|unpaid|owes? (us|me)|collect/.test(q)) return "overdue";
  if (/\bbills?\b|payable|supplier|we owe/.test(q)) return "payables";
  if (/which branch|each branch|by branch|branches|best branch|top branch|compare.*branch|branch.*(most|least|best|worst)/.test(q)) return "branches";
  if (/(best|top)[- ]?sell|products?|items?|what sells|popular/.test(q)) return "topItems";
  if (/forecast|next month|predict|expect|projection|project(ed)?\b/.test(q)) return "forecast";
  if (/cash|liquidity|bank balance/.test(q)) return "cash";
  if (/expense|spend|spent|cost|why.*(increase|rise|went up|grow)/.test(q)) return "expenses";
  if (/margin/.test(q)) return "margin";
  if (/profit|net|make money|did we make|did my branch make|\bmade\b|earn/.test(q)) return "profit";
  if (/revenue|sales|income|trend|turnover|\bsell/.test(q)) return "revenue";
  return "help";
}

/** The month a question names ("in October", "last month", "this month"), else the fallback. */
function monthOf(db: DemoDb, text: string, fallback: string): { month: string; known: boolean } {
  const q = text.toLowerCase();
  if (/this month|so far|month to date|today/.test(q)) return { month: monthKey(0), known: true };
  if (/last month|previous month/.test(q)) return { month: monthKey(1), known: true };
  const named = /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/.exec(q);
  if (named) {
    const full = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].find((m) => m.startsWith(named[1].slice(0, 3)))!;
    const index = monthIndexOf(full);
    const year = /\b(20\d\d)\b/.exec(q)?.[1];
    const candidates = knownMonths(db).filter((m) => Number(m.slice(5, 7)) - 1 === index && (!year || m.startsWith(year)));
    const month = candidates.at(-1);
    if (month) return { month, known: true };
    const y = year ?? monthKey(0).slice(0, 4);
    return { month: `${y}-${String(index + 1).padStart(2, "0")}`, known: false };
  }
  return { month: fallback, known: true };
}

const quote = (s: string) => s.replace(/'/g, "''");

function sql(db: DemoDb, select: string, from: string, branchId: string | null, extra = "", tail = "") {
  const where = [`business_id = '${db.core.business.business_id}'`, ...(branchId ? [`branch_id = '${quote(branchId)}'`] : []), ...(extra ? [extra] : [])];
  return `SELECT ${select}\nFROM ${from}\nWHERE ${where.join("\n  AND ")}${tail ? `\n${tail}` : ""}\nLIMIT 500;`;
}

const scopeText = (db: DemoDb, branchId: string | null) => (branchId ? branchName(db, branchId) : "all branches");
const isCurrent = (month: string) => month === monthKey(0);
const dayOfMonth = () => new Date(Date.now() + 7 * 3_600_000).getUTCDate();

/** Last month cut to the same number of days, so a month-to-date figure is compared fairly */
function comparable(db: DemoDb, month: string, branchId: string | null): { prev: Totals | null; against: string } {
  const prevMonth = shiftMonth(month, -1);
  const prev = totals(db, prevMonth, branchId);
  if (!prev || !isCurrent(month)) return { prev, against: monthShort(prevMonth) };
  const f = Math.min(1, dayOfMonth() / 30);
  return {
    prev: { month: prevMonth, income: round2(prev.income * f), expense: round2(prev.expense * f), profit: round2(prev.profit * f) },
    against: `1–${dayOfMonth()} ${monthNameOnly(prevMonth).slice(0, 3)}`,
  };
}

const highlight = (label: string, value: number, change: number | null, against: string | null, riseIsBad = false): BackendHighlight => ({
  label,
  value: round2(value),
  currency: "USD",
  change_pct: change,
  against: change === null ? null : against,
  rise_is_bad: riseIsBad,
});

const periodLabel = (month: string) => (isCurrent(month) ? `1–${dayOfMonth()} ${monthShort(month)}` : monthShort(month));

const lastMonths = (db: DemoDb, count: number, includeCurrent: boolean) => {
  const months = knownMonths(db).filter((m) => includeCurrent || !isCurrent(m));
  return months.slice(-count);
};

const noData = (db: DemoDb, month: string, branchId: string | null): Answer => ({
  status: "INCONCLUSIVE",
  model_response: {
    narrative: `There are no records for ${monthLong(month)} yet, so I can't give figures for that month. Your records start in ${monthLong(knownMonths(db)[0])}.`,
    sql_executed: sql(db, "SUM(amount)", "transactions", branchId, `transaction_date BETWEEN '${month}-01' AND '${month}-31'`),
    citations: ["transactions"],
    row_count: 0,
    follow_up_suggestions: ["How much profit did we make last month?", "Show my revenue trend for the last 12 months"],
  },
});

function profit(db: DemoDb, q: Question, month: string): Answer {
  const t = totals(db, month, q.branchId);
  if (!t) return noData(db, month, q.branchId);
  const { prev, against } = comparable(db, month, q.branchId);
  const margin = marginOf(t);
  const profitChange = prev ? percentChange(t.profit, prev.profit) : null;
  const months = lastMonths(db, 6, true);
  const rows = months.flatMap((m) => {
    const x = totals(db, m, q.branchId);
    return x ? [[m, x.income, x.expense, x.profit]] : [];
  });
  const scope = scopeText(db, q.branchId);
  const partial = isCurrent(month) ? ` (1–${dayOfMonth()} ${monthNameOnly(month)}, month to date)` : "";
  const trend =
    profitChange === null ? "" : profitChange >= 0 ? ` That is ${pct(profitChange)} better than ${against}.` : ` That is ${pct(profitChange)} below ${against}.`;
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Net profit for ${scope} in ${monthLong(month)}${partial} is ${usd(t.profit)}: revenue of ${usd(t.income)} less expenses of ${usd(t.expense)}, a margin of ${margin.toFixed(1)}%.${trend}`,
      highlights: [
        highlight(`Net profit · ${periodLabel(month)}`, t.profit, profitChange, against),
        highlight(`Revenue · ${periodLabel(month)}`, t.income, prev ? percentChange(t.income, prev.income) : null, against),
        highlight(`Expenses · ${periodLabel(month)}`, t.expense, prev ? percentChange(t.expense, prev.expense) : null, against, true),
      ],
      table_data: { columns: ["month", "revenue_usd", "expenses_usd", "profit_usd"], rows },
      chart_config: { type: "line", x: "month", y: ["revenue_usd", "expenses_usd", "profit_usd"] },
      sql_executed: sql(db, "DATE_TRUNC('month', transaction_date) AS month, SUM(income) AS revenue_usd, SUM(expense) AS expenses_usd, SUM(income - expense) AS profit_usd", "transactions", q.branchId, "transaction_date >= CURRENT_DATE - INTERVAL '6 months'", "GROUP BY 1\nORDER BY 1"),
      citations: ["transactions", "sales"],
      row_count: rows.length,
      insight:
        margin >= 22
          ? `A ${margin.toFixed(1)}% margin is healthy for a mini-mart. Keeping inventory purchases in step with sales is the easiest way to hold it.`
          : `A ${margin.toFixed(1)}% margin is on the thin side for a mini-mart. Inventory purchases are your biggest cost, so check slow-moving stock before the next order.`,
      follow_up_suggestions: ["What caused my expenses to increase?", "Which items sell best?", "What is my cash position?"],
    },
  };
}

function margin(db: DemoDb, q: Question): Answer {
  const months = lastMonths(db, 6, false);
  const rows = months.flatMap((m) => {
    const x = totals(db, m, q.branchId);
    return x ? [[m, x.income, x.profit, marginOf(x)]] : [];
  });
  const last = totals(db, months.at(-1)!, q.branchId)!;
  const first = totals(db, months[0], q.branchId)!;
  const best = rows.reduce((a, b) => (Number(b[3]) > Number(a[3]) ? b : a));
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Your profit margin for ${scopeText(db, q.branchId)} was ${marginOf(last).toFixed(1)}% in ${monthLong(last.month)}, against ${marginOf(first).toFixed(1)}% in ${monthLong(first.month)}. The best month of the last six was ${monthLong(String(best[0]))} at ${Number(best[3]).toFixed(1)}%.`,
      highlights: [highlight(`Net profit · ${monthShort(last.month)}`, last.profit, percentChange(last.profit, totals(db, shiftMonth(last.month, -1), q.branchId)?.profit ?? 0), monthShort(shiftMonth(last.month, -1)))],
      table_data: { columns: ["month", "revenue_usd", "profit_usd", "margin_pct"], rows },
      sql_executed: sql(db, "DATE_TRUNC('month', transaction_date) AS month, SUM(income) AS revenue_usd, SUM(income - expense) AS profit_usd, ROUND(100.0 * SUM(income - expense) / NULLIF(SUM(income), 0), 1) AS margin_pct", "transactions", q.branchId, "transaction_date >= CURRENT_DATE - INTERVAL '6 months'", "GROUP BY 1\nORDER BY 1"),
      citations: ["transactions"],
      row_count: rows.length,
      insight: "Margins move most with inventory purchases. Buying in larger lots for your best sellers, and less of the slow ones, usually adds a point or two.",
      follow_up_suggestions: ["What were my top expenses last month?", "Which items sell best?", "Forecast next month's revenue"],
    },
  };
}

function revenue(db: DemoDb, q: Question): Answer {
  const months = lastMonths(db, 12, false);
  const rows = months.flatMap((m) => {
    const x = totals(db, m, q.branchId);
    return x ? [[m, x.income]] : [];
  });
  const last = totals(db, months.at(-1)!, q.branchId)!;
  const prev = totals(db, shiftMonth(last.month, -1), q.branchId);
  const first = totals(db, months[0], q.branchId)!;
  const best = rows.reduce((a, b) => (Number(b[1]) > Number(a[1]) ? b : a));
  const growth = percentChange(last.income, first.income) ?? 0;
  const mtd = totals(db, monthKey(0), q.branchId);
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Revenue for ${scopeText(db, q.branchId)} was ${usd(last.income)} in ${monthLong(last.month)}${prev ? `, ${pct(percentChange(last.income, prev.income) ?? 0)} on ${monthLong(prev.month)}` : ""}. Over the last 12 months revenue has ${growth >= 0 ? "grown" : "fallen"} ${Math.abs(growth).toFixed(1)}%, and the strongest month was ${monthLong(String(best[0]))} at ${usd(Number(best[1]))}.${mtd ? ` So far this month you have taken ${usd(mtd.income)}.` : ""}`,
      highlights: [
        highlight(`Revenue · ${monthShort(last.month)}`, last.income, prev ? percentChange(last.income, prev.income) : null, prev ? monthShort(prev.month) : null),
        ...(mtd ? [highlight(`Revenue · ${periodLabel(mtd.month)}`, mtd.income, null, null)] : []),
      ],
      table_data: { columns: ["month", "revenue_usd"], rows },
      chart_config: { type: "line", x: "month", y: ["revenue_usd"] },
      sql_executed: sql(db, "DATE_TRUNC('month', sale_date) AS month, SUM(total_amount_usd) AS revenue_usd", "sales", q.branchId, "sale_date >= CURRENT_DATE - INTERVAL '12 months'", "GROUP BY 1\nORDER BY 1"),
      citations: ["sales"],
      row_count: rows.length,
      insight: "December to February and April (Khmer New Year) are your busiest months. Stock up on drinks and snacks a few weeks ahead.",
      follow_up_suggestions: ["Which branch earned the most last month?", "Which items sell best?", "Forecast next month's revenue"],
    },
  };
}

function expenses(db: DemoDb, q: Question, month: string): Answer {
  const now = totals(db, month, q.branchId);
  if (!now) return noData(db, month, q.branchId);
  const prevMonth = shiftMonth(month, -1);
  const before = totals(db, prevMonth, q.branchId);
  const cur = expensesByCategory(db, month, q.branchId);
  const old = new Map(expensesByCategory(db, prevMonth, q.branchId).map((c) => [c.category_name, c.amount]));
  const curCol = `${monthNameOnly(month).toLowerCase()}_usd`;
  const prevCol = `${monthNameOnly(prevMonth).toLowerCase()}_usd`;
  const rows = cur.map((c) => {
    const earlier = old.get(c.category_name) ?? 0;
    return [c.category_name, earlier, c.amount, round2(c.amount - earlier)] as [string, number, number, number];
  });
  const risers = [...rows].filter((r) => r[3] > 0).sort((a, b) => b[3] - a[3]);
  const change = before ? percentChange(now.expense, before.expense) : null;
  const diff = before ? round2(now.expense - before.expense) : 0;
  const up = diff >= 0;
  const top = cur.slice(0, 3).map((c) => `${c.category_name} (${usd(c.amount)})`).join(", ");
  const riserText = risers
    .slice(0, 2)
    .map((r) => `${r[0]} (+${usd(r[3])}${r[1] ? `, ${pct(percentChange(r[2], r[1]) ?? 0)}` : ""})`)
    .join(" and ");
  const partial = isCurrent(month) ? " This month isn't over yet, so the comparison will even out as more costs come in." : "";
  const narrative = before
    ? `Expenses for ${scopeText(db, q.branchId)} in ${monthLong(month)} were ${usd(now.expense)}, ${up ? "up" : "down"} ${usd(Math.abs(diff))} (${pct(change ?? 0)}) on ${monthLong(prevMonth)}.${risers.length ? ` The biggest increases were ${riserText}.` : ""} Your largest costs were ${top}.${partial}`
    : `Expenses for ${scopeText(db, q.branchId)} in ${monthLong(month)} were ${usd(now.expense)}. Your largest costs were ${top}.`;
  const utilitiesLead = risers[0]?.[0] === "Utilities";
  return {
    status: "ANSWERED",
    model_response: {
      narrative,
      highlights: [highlight(`Expenses · ${periodLabel(month)}`, now.expense, change, monthShort(prevMonth), true)],
      table_data: { columns: ["category", prevCol, curCol, "change_usd"], rows },
      chart_config: { type: "bar", x: "category", y: [prevCol, curCol] },
      sql_executed: sql(
        db,
        `c.category_name AS category,\n  SUM(t.amount) FILTER (WHERE t.transaction_date BETWEEN '${prevMonth}-01' AND '${prevMonth}-31') AS ${prevCol},\n  SUM(t.amount) FILTER (WHERE t.transaction_date BETWEEN '${month}-01' AND '${month}-31') AS ${curCol}`,
        "transactions t JOIN business_categories c ON c.category_id = t.category_id",
        q.branchId,
        "t.transaction_type = 'EXPENSE'",
        "GROUP BY 1\nORDER BY 3 DESC",
      ),
      citations: ["transactions", "business_categories", "bills"],
      row_count: rows.length,
      insight: utilitiesLead
        ? "Electricity usually climbs in the hot season. Checking fridge door seals and setting the air conditioning to 26°C can take 10–15% off the bill."
        : `${cur[0]?.category_name ?? "Inventory purchases"} is ${cur[0]?.percentage_of_total ?? 0}% of your spending. That is the first place to look for savings.`,
      follow_up_suggestions: ["How much profit did we make last month?", "Which bills are overdue?", "What is my cash position?"],
    },
  };
}

function branches(db: DemoDb, q: Question, month: string): Answer {
  const ids = scopeBranches(db, null);
  const data = ids.flatMap((id) => {
    const t = totals(db, month, id);
    return t ? [{ id, name: branchName(db, id), ...t }] : [];
  });
  if (data.length === 0) return noData(db, month, null);
  const spending = /spen|expense|cost/i.test(q.message);
  const key = spending ? "expense" : "income";
  const sorted = [...data].sort((a, b) => b[key] - a[key]);
  const total = data.reduce((s, d) => s + d[key], 0);
  const [first, second, third] = sorted;
  const bestMargin = [...data].sort((a, b) => marginOf(b) - marginOf(a))[0];
  const what = spending ? "spent the most" : "earned the most";
  const amountWord = spending ? "in expenses" : "in revenue";
  const narrative = `${first.name} ${what} in ${monthLong(month)}: ${usd(first[key])} ${amountWord}, ${((first[key] / total) * 100).toFixed(0)}% of the total.${second ? ` ${second.name} followed with ${usd(second[key])}` : ""}${third ? `, then ${third.name} with ${usd(third[key])}.` : "."} ${bestMargin.name} had the best margin at ${marginOf(bestMargin).toFixed(1)}%.`;
  return {
    status: "ANSWERED",
    model_response: {
      narrative,
      highlights: [highlight(`${first.name} · ${periodLabel(month)}`, first[key], percentChange(first[key], totals(db, shiftMonth(month, -1), first.id)?.[key] ?? 0), monthShort(shiftMonth(month, -1)), spending)],
      table_data: { columns: ["branch_name", "revenue_usd", "expenses_usd", "profit_usd"], rows: sorted.map((d) => [d.name, d.income, d.expense, d.profit]) },
      chart_config: { type: "bar", x: "branch_name", y: ["revenue_usd", "expenses_usd"] },
      sql_executed: sql(db, "b.branch_name, SUM(t.income) AS revenue_usd, SUM(t.expense) AS expenses_usd, SUM(t.income - t.expense) AS profit_usd", "transactions t JOIN branches b ON b.branch_id = t.branch_id", null, `t.transaction_date BETWEEN '${month}-01' AND '${month}-31'`, `GROUP BY 1\nORDER BY ${spending ? 3 : 2} DESC`),
      citations: ["transactions", "branches"],
      row_count: data.length,
      insight: `${bestMargin.name} turns the most of each dollar into profit. Its stock mix and staffing are worth copying at the other branches.`,
      follow_up_suggestions: [spending ? "Which branch earned the most last month?" : "Which branch spent the most last month?", "What caused my expenses to increase?", "Which items are running low on stock?"],
    },
  };
}

function bestItems(db: DemoDb, q: Question, month: string): Answer {
  const list = topItems(db, month, q.branchId, 8);
  if (list.length === 0) return noData(db, month, q.branchId);
  const t = totals(db, month, q.branchId)!;
  const top3 = list.slice(0, 3).map((i) => `${i.item_name} (${usd(i.total_sales)})`).join(", ");
  const share = (list.slice(0, 3).reduce((s, i) => s + i.total_sales, 0) / t.income) * 100;
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Your best sellers for ${scopeText(db, q.branchId)} in ${monthLong(month)} were ${top3}. Together the top three brought in ${share.toFixed(0)}% of the month's revenue.`,
      table_data: { columns: ["item_name", "quantity_sold", "sales_usd"], rows: list.map((i) => [i.item_name, i.quantity_sold, i.total_sales]) },
      chart_config: { type: "bar", x: "item_name", y: ["sales_usd"] },
      sql_executed: sql(db, "i.item_name, SUM(si.quantity) AS quantity_sold, SUM(si.line_total_usd) AS sales_usd", "sale_items si JOIN sales s ON s.sale_id = si.sale_id JOIN items i ON i.item_id = si.item_id", q.branchId, `s.sale_date BETWEEN '${month}-01' AND '${month}-31'`, "GROUP BY 1\nORDER BY 3 DESC"),
      citations: ["sale_items", "items"],
      row_count: list.length,
      insight: `Keep ${list[0].item_name} and ${list[1]?.item_name ?? "your other best sellers"} well stocked: running out of a top seller costs more than holding a few extra cases.`,
      follow_up_suggestions: ["Which items are running low on stock?", "How much profit did we make last month?", "Which branch earned the most last month?"],
    },
  };
}

function stock(db: DemoDb, q: Question): Answer {
  const list = lowStock(db, q.branchId);
  if (list.length === 0) {
    return {
      status: "ANSWERED",
      model_response: {
        narrative: `Good news: every active item at ${scopeText(db, q.branchId)} is at or above its minimum stock level.`,
        sql_executed: sql(db, "i.item_name, s.quantity, i.minimum_stock", "item_stock s JOIN items i ON i.item_id = s.item_id", q.branchId, "s.quantity < i.minimum_stock"),
        citations: ["items"],
        row_count: 0,
        follow_up_suggestions: ["Which items sell best?", "What were my top expenses last month?"],
      },
    };
  }
  const out = list.filter((l) => l.on_hand === 0);
  const shown = list.slice(0, 12);
  const outText = out.length
    ? ` ${out.length === 1 ? "One is" : `${out.length} are`} already out of stock: ${out.slice(0, 4).map((l) => `${l.item_name}${q.branchId ? "" : ` at ${branchName(db, l.branch_id)}`}`).join(", ")}.`
    : "";
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `${list.length} item${list.length === 1 ? " is" : "s are"} below the minimum stock level at ${scopeText(db, q.branchId)}.${outText} The list below starts with the most urgent.`,
      table_data: {
        columns: ["item_name", ...(q.branchId ? [] : ["branch"]), "quantity_on_hand", "minimum_stock"],
        rows: shown.map((l) => [l.item_name, ...(q.branchId ? [] : [branchName(db, l.branch_id)]), l.on_hand, l.minimum_stock]),
      },
      sql_executed: sql(db, "i.item_name, b.branch_name AS branch, s.quantity AS quantity_on_hand, i.minimum_stock", "item_stock s JOIN items i ON i.item_id = s.item_id JOIN branches b ON b.branch_id = s.branch_id", q.branchId, "i.is_active AND s.quantity < i.minimum_stock", "ORDER BY s.quantity::numeric / i.minimum_stock"),
      citations: ["items", "branches"],
      row_count: list.length,
      truncated: false,
      insight: "Reorder the out-of-stock items first. If one branch has extra, a stock transfer is faster than a new supplier order.",
      follow_up_suggestions: ["Which items sell best?", "Which bills are overdue?", "What is my cash position?"],
    },
  };
}

function overdue(db: DemoDb, q: Question): Answer {
  const month = monthKey(1);
  const open = openAmounts(db, month, q.branchId);
  const r = rng(`overdue:${q.branchId ?? "all"}`);
  const customers = db.core.customers.filter((c) => c.is_active);
  const count = Math.min(5, customers.length);
  const picked = [...customers].sort(() => r.next() - 0.5).slice(0, count);
  const weights = picked.map(() => r.float(0.5, 1.5));
  const sum = weights.reduce((s, w) => s + w, 0);
  let left = open.receivables_overdue;
  const rows = picked
    .map((c, i) => {
      const amount = i === picked.length - 1 ? round2(left) : round2((open.receivables_overdue * weights[i]) / sum);
      left -= amount;
      const days = r.int(4, 48);
      return [`INV-${monthKey(2).replace("-", "")}-${String(r.int(10, 99)).padStart(3, "0")}`, c.customer_name, dateAgo(days), days, amount] as [string, string, string, number, number];
    })
    .sort((a, b) => b[3] - a[3]);
  const oldest = rows[0];
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `${rows.length} invoices for ${scopeText(db, q.branchId)} are overdue, ${usd(open.receivables_overdue)} in all, out of ${usd(open.receivables)} still to collect. The oldest is ${oldest[0]} from ${oldest[1]}, ${oldest[3]} days past due (${usd(oldest[4])}).`,
      highlights: [highlight("Overdue invoices", open.receivables_overdue, null, null), highlight("Still to collect", open.receivables, null, null)],
      table_data: { columns: ["invoice_number", "customer_name", "due_date", "days_overdue", "amount_usd"], rows },
      sql_executed: sql(db, "i.invoice_number, c.customer_name, i.due_date, CURRENT_DATE - i.due_date AS days_overdue, i.balance_due AS amount_usd", "invoices i JOIN customers c ON c.customer_id = i.customer_id", q.branchId, "i.status IN ('SENT', 'PARTIALLY_PAID') AND i.due_date < CURRENT_DATE", "ORDER BY days_overdue DESC"),
      citations: ["invoices"],
      row_count: rows.length,
      insight: `Start with ${oldest[1]}: invoices more than 30 days late are much harder to collect. A friendly reminder on Telegram often works faster than email.`,
      follow_up_suggestions: ["Which bills are overdue?", "What is my cash position?", "How much profit did we make last month?"],
    },
  };
}

function payables(db: DemoDb, q: Question): Answer {
  const month = monthKey(1);
  const open = openAmounts(db, month, q.branchId);
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `You owe suppliers ${usd(open.payables)} for ${scopeText(db, q.branchId)}, of which ${usd(open.payables_overdue)} is past its due date. Most of it is inventory purchases from your drinks and dry-goods suppliers.`,
      highlights: [highlight("Bills to pay", open.payables, null, null, true), highlight("Overdue bills", open.payables_overdue, null, null, true)],
      sql_executed: sql(db, "SUM(balance_due) AS payables_usd, SUM(balance_due) FILTER (WHERE due_date < CURRENT_DATE) AS overdue_usd", "bills", q.branchId, "status IN ('OPEN', 'PARTIALLY_PAID')"),
      citations: ["bills"],
      row_count: 1,
      insight: "Paying the overdue bills first protects your supplier terms; the rest can follow your usual payment run.",
      follow_up_suggestions: ["Which invoices are overdue?", "What is my cash position?", "What were my top expenses last month?"],
    },
  };
}

function cash(db: DemoDb, q: Question): Answer {
  const months = lastMonths(db, 6, false);
  const flows = months.flatMap((m) => {
    const c = cashFlow(db, m, q.branchId);
    return c ? [c] : [];
  });
  const last = flows.at(-1)!;
  const prev = flows.at(-2);
  const net = round2(last.inflows - last.outflows);
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Cash for ${scopeText(db, q.branchId)} closed ${monthLong(last.month)} at ${usd(last.closing)}. ${usd(last.inflows)} came in and ${usd(last.outflows)} went out, a net ${net >= 0 ? "gain" : "drop"} of ${usd(Math.abs(net))}. Cash has ${last.closing >= flows[0].opening ? "grown" : "fallen"} from ${usd(flows[0].opening)} six months ago.`,
      highlights: [
        highlight(`Closing cash · ${monthShort(last.month)}`, last.closing, prev ? percentChange(last.closing, prev.closing) : null, prev ? monthShort(prev.month) : null),
        highlight(`Net cash flow · ${monthShort(last.month)}`, net, null, null),
      ],
      table_data: { columns: ["month", "cash_in_usd", "cash_out_usd", "net_usd"], rows: flows.map((c) => [c.month, c.inflows, c.outflows, round2(c.inflows - c.outflows)]) },
      chart_config: { type: "bar", x: "month", y: ["cash_in_usd", "cash_out_usd"] },
      sql_executed: sql(db, "DATE_TRUNC('month', transaction_date) AS month, SUM(amount) FILTER (WHERE direction = 'IN') AS cash_in_usd, SUM(amount) FILTER (WHERE direction = 'OUT') AS cash_out_usd", "transactions t JOIN financial_accounts a ON a.account_id = t.account_id", q.branchId, "transaction_date >= CURRENT_DATE - INTERVAL '6 months'", "GROUP BY 1\nORDER BY 1"),
      citations: ["transactions", "financial_accounts"],
      row_count: flows.length,
      insight: `Your closing cash covers about ${(last.closing / (last.outflows / 30)).toFixed(0)} days of spending. Keeping at least 30 days on hand is a good buffer for a retail chain.`,
      follow_up_suggestions: ["Which invoices are overdue?", "Which bills are overdue?", "Forecast next month's revenue"],
    },
  };
}

function forecast(db: DemoDb, q: Question): Answer {
  const months = lastMonths(db, 6, false);
  const series = months.map((m) => totals(db, m, q.branchId)!).filter(Boolean);
  const recent = series.slice(-3);
  const growth = recent.length > 1 ? (recent.at(-1)!.income / recent[0].income) ** (1 / (recent.length - 1)) : 1;
  const nextMonth = monthKey(-1);
  const season = [12, 1, 2, 4].includes(Number(nextMonth.slice(5, 7))) ? 1.06 : 1;
  const expected = round2(series.at(-1)!.income * growth * season);
  const direction = expected > series.at(-1)!.income * 1.01 ? "up" : expected < series.at(-1)!.income * 0.99 ? "down" : "flat";
  return {
    status: "ANSWERED",
    model_response: {
      narrative: `Based on the last three months and the usual seasonal pattern, I expect revenue for ${scopeText(db, q.branchId)} of about ${usd(expected)} in ${monthLong(nextMonth)}, ${direction === "flat" ? "about the same as" : direction === "up" ? "up from" : "down from"} ${usd(series.at(-1)!.income)} in ${monthLong(series.at(-1)!.month)}. Treat it as a guide: a range of ±8% is realistic.`,
      highlights: [highlight(`Expected revenue · ${monthShort(nextMonth)}`, expected, percentChange(expected, series.at(-1)!.income), monthShort(series.at(-1)!.month))],
      table_data: { columns: ["month", "revenue_usd"], rows: [...series.map((s) => [s.month, s.income]), [`${nextMonth}`, expected]] },
      chart_config: { type: "line", x: "month", y: ["revenue_usd"] },
      sql_executed: sql(db, "DATE_TRUNC('month', sale_date) AS month, SUM(total_amount_usd) AS revenue_usd", "sales", q.branchId, "sale_date >= CURRENT_DATE - INTERVAL '6 months'", "GROUP BY 1\nORDER BY 1"),
      citations: ["sales", "monthly_reports"],
      row_count: series.length + 1,
      insight: "The last point on the chart is the forecast. Plan purchases for your best sellers around it, and check again mid-month.",
      follow_up_suggestions: ["Which items sell best?", "What is my cash position?", "How much profit did we make last month?"],
    },
  };
}

function help(db: DemoDb, q: Question): Answer {
  const last = totals(db, monthKey(1), q.branchId);
  return {
    status: "ANSWERED",
    model_response: {
      narrative: [
        `I'm your FinSight copilot for ${db.core.business.business_name}${q.branchId ? ` (${branchName(db, q.branchId)})` : ""}. I answer from your own records, for example:`,
        "• Profit, revenue and expenses for any month, and what changed",
        q.role === "BRANCH_MANAGER" ? "• How your branch is trending month by month" : "• Which branch earned or spent the most",
        "• Cash position, overdue invoices and bills to pay",
        "• Best-selling items and items running low on stock",
        "• A revenue forecast for next month",
        "",
        last ? `Last month you made ${usd(last.profit)} profit on ${usd(last.income)} of revenue. Ask me about it in English or Khmer.` : "Ask me in English or Khmer.",
      ].join("\n"),
      citations: [],
      row_count: 0,
      follow_up_suggestions: ["How much profit did we make last month?", "What caused my expenses to increase?", "Which items are running low on stock?"],
    },
  };
}

const refusal = (narrative: string): Answer => ({
  status: "INCONCLUSIVE",
  model_response: {
    narrative,
    sql_executed: null,
    citations: [],
    row_count: 0,
    follow_up_suggestions: ["How much profit did we make last month?", "What caused my expenses to increase?", "Which items sell best?"],
  },
});

// ---- Khmer -------------------------------------------------------------------------------------------------

const KHMER_LEAD: Partial<Record<Intent, (a: BackendModelResponse) => string>> = {
  expenses: (a) => {
    const rows = a.table_data?.rows ?? [];
    const top = [...rows].sort((x, y) => Number(y[3]) - Number(x[3]))[0];
    return top ? `ចំណាយដែលកើនឡើងច្រើនជាងគេគឺ ${top[0]} (+${usd(Number(top[3]))})។ ` : "";
  },
  lowStock: (a) => `មានទំនិញ ${a.row_count ?? 0} មុខ ដែលស្តុកនៅក្រោមកម្រិតអប្បបរមា។ `,
  branches: (a) => {
    const first = a.table_data?.rows[0];
    return first ? `សាខា ${first[0]} រកចំណូលបានច្រើនជាងគេ (${usd(Number(first[1]))})។ ` : "";
  },
  topItems: (a) => {
    const first = a.table_data?.rows[0];
    return first ? `ទំនិញលក់ដាច់ជាងគេគឺ ${first[0]} (${usd(Number(first[2]))})។ ` : "";
  },
  overdue: (a) => `មានវិក្កយបត្រហួសកាលកំណត់ ${a.table_data?.rows.length ?? 0} សរុប ${usd(a.highlights?.[0]?.value ?? 0)}។ `,
};

function inKhmer(db: DemoDb, q: Question, intent: Intent, answer: Answer): Answer {
  if (answer.status !== "ANSWERED") return answer;
  const month = monthKey(1);
  const t = totals(db, month, q.branchId);
  const prev = totals(db, shiftMonth(month, -1), q.branchId);
  const scope = q.branchId ? ` សាខា ${branchName(db, q.branchId)}` : " គ្រប់សាខា";
  const change = t && prev ? percentChange(t.income, prev.income) ?? 0 : 0;
  const summary = t
    ? `សង្ខេបហិរញ្ញវត្ថុខែ ${monthLong(month)}${scope}៖ ចំណូលសរុប ${usd(t.income)} ចំណាយសរុប ${usd(t.expense)} និងប្រាក់ចំណេញសុទ្ធ ${usd(t.profit)} (អត្រាប្រាក់ចំណេញ ${marginOf(t).toFixed(1)}%)។ ធៀបនឹងខែមុន ចំណូល${change >= 0 ? "កើនឡើង" : "ថយចុះ"} ${Math.abs(change).toFixed(1)}%។`
    : "";
  const lead = KHMER_LEAD[intent]?.(answer.model_response) ?? "";
  return {
    status: "ANSWERED",
    model_response: {
      ...answer.model_response,
      narrative: `${lead}${summary}`.trim() || answer.model_response.narrative,
      language: "km",
      insight: "សូមពិនិត្យតារាង និងក្រាហ្វខាងក្រោម ដើម្បីមើលតួលេខលម្អិត។",
      follow_up_suggestions: ["ចំណាយធំៗក្នុងខែមុនមានអ្វីខ្លះ?", "ទំនិញណាខ្លះជិតអស់ស្តុក?", "សាច់ប្រាក់របស់ខ្ញុំនៅសល់ប៉ុន្មាន?"],
    },
  };
}

// ---- Entry -------------------------------------------------------------------------------------------------

export function answerQuestion(db: DemoDb, q: Question): Answer {
  const text = q.message.trim();
  if (OFF_TOPIC.test(text) && !FINANCE.test(text)) {
    return refusal(
      `I can only help with questions about ${db.core.business.business_name}'s own finances: revenue, expenses, profit, cash, invoices, bills and stock. Try asking "How much profit did we make last month?"`,
    );
  }
  if (q.role === "BRANCH_MANAGER" && q.branchId) {
    const own = branchName(db, q.branchId).toLowerCase();
    const others = db.core.branches.filter((b) => b.branch_id !== q.branchId).map((b) => b.branch_name.toLowerCase().split(/\s|–/)[0]);
    const asksOthers = /all branches|other branch|each branch|every branch|compare.*branch|which branch|branches/i.test(text) || others.some((name) => name.length > 3 && text.toLowerCase().includes(name) && !own.includes(name));
    if (asksOthers) {
      return refusal(`You can only see figures for your own branch, ${branchName(db, q.branchId)}. Ask me about ${branchName(db, q.branchId)}'s revenue, expenses, stock or cash instead.`);
    }
  }

  const khmer = q.language === "km" || /[ក-៿]/.test(text) || /\bkhmer\b/i.test(text);
  let intent = intentOf(text);
  if (intent === "help" && khmer) intent = "profit";
  const fallbackMonth = monthKey(1);
  const { month, known } = monthOf(db, text, fallbackMonth);
  if (!known && ["profit", "expenses", "branches", "topItems"].includes(intent)) return noData(db, month, q.branchId);

  let answer: Answer;
  switch (intent) {
    case "lowStock":
      answer = stock(db, q);
      break;
    case "overdue":
      answer = overdue(db, q);
      break;
    case "payables":
      answer = payables(db, q);
      break;
    case "branches":
      answer = branches(db, q, month);
      break;
    case "topItems":
      answer = bestItems(db, q, month);
      break;
    case "forecast":
      answer = forecast(db, q);
      break;
    case "cash":
      answer = cash(db, q);
      break;
    case "expenses":
      answer = expenses(db, q, month);
      break;
    case "margin":
      answer = margin(db, q);
      break;
    case "profit":
      answer = profit(db, q, month);
      break;
    case "revenue":
      answer = revenue(db, q);
      break;
    default:
      answer = help(db, q);
  }
  return khmer ? inKhmer(db, q, intent, answer) : { ...answer, model_response: { language: "en", ...answer.model_response } };
}
