import "server-only";

import { conflict, invalid, notFound } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { dateAgo, isoNow, monthBounds, newId } from "../../core/util";
import { type BankingState, type Currency, type StatementLine, accountInScope, bankingState, fromUsd, roundFor } from "./state";
import { findAccount, ruleMatches } from "./views";

/** The AI service's statement import (capture, cleanup, validate, submit) and category suggestions (`/ai/...`). */

type Row = {
  row_id?: string;
  line_index?: number;
  transaction_date?: string;
  transaction_time?: string | null;
  description?: string;
  reference_number?: string | null;
  transaction_type?: "INCOME" | "EXPENSE" | null;
  original_amount?: string | number | null;
  original_currency?: Currency | null;
  balance_after?: string | number | null;
  balance_verified?: boolean;
  confidence?: number | null;
  issues?: unknown[];
};

const money = (n: number, currency: Currency) => (currency === "KHR" ? String(Math.round(n)) : n.toFixed(2));

// ---- Category suggestions ----

const KEYWORDS: [RegExp, string, "INCOME" | "EXPENSE"][] = [
  [/deposit|takings|sales|khqr|settlement/i, "Sales", "INCOME"],
  [/interest|rebate|refund|cashback/i, "Other income", "INCOME"],
  [/delivery fee|catering/i, "Delivery fees", "INCOME"],
  [/fee|charge|commission/i, "Bank fees", "EXPENSE"],
  [/power|water|electric|internet|phone/i, "Utilities", "EXPENSE"],
  [/rent|lease/i, "Rent", "EXPENSE"],
  [/salar|payroll|wage/i, "Salaries", "EXPENSE"],
  [/stock|wholesale|distribut|supplier|purchase/i, "Inventory purchases", "EXPENSE"],
  [/fuel|tuk|transport|grab|taxi/i, "Transport", "EXPENSE"],
  [/repair|service|maint/i, "Maintenance", "EXPENSE"],
  [/promo|advert|marketing|boost/i, "Marketing", "EXPENSE"],
  [/bag|clean|suppl|office mart/i, "Store supplies", "EXPENSE"],
];

type SuggestCategory = { business_category_id: string; category_name: string; category_type: string; is_active?: boolean };
type SuggestRule = { business_category_rule_id: string; business_category_id: string; match_type: "CONTAINS" | "STARTS_WITH" | "EQUALS"; match_text: string; is_active?: boolean };

function suggest(ctx: Ctx) {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  const items = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [];
  const categories = (Array.isArray(body.categories) ? body.categories : []) as SuggestCategory[];
  const rules = (Array.isArray(body.rules) ? body.rules : []) as SuggestRule[];
  const history = (Array.isArray(body.history) ? body.history : []) as { description: string; business_category_id: string }[];
  const usable = categories.filter((c) => c.is_active !== false);
  const byId = new Map(usable.map((c) => [c.business_category_id, c]));
  return {
    suggestions: items.map((item) => {
      const id = String(item.item_id ?? "");
      const description = String(item.description ?? "");
      const type = item.transaction_type === "INCOME" ? "INCOME" : "EXPENSE";
      const rule = rules.find((r) => r.is_active !== false && byId.has(r.business_category_id) && ruleMatches(r, description));
      if (rule) {
        return { item_id: id, business_category_id: rule.business_category_id, category_name: byId.get(rule.business_category_id)!.category_name, category_source: "RULE", business_category_rule_id: rule.business_category_rule_id, reason: `Matches the rule "${rule.match_text}".` };
      }
      const same = history.find((h) => h.description.trim().toLowerCase() === description.trim().toLowerCase() && byId.has(h.business_category_id));
      if (same) {
        return { item_id: id, business_category_id: same.business_category_id, category_name: byId.get(same.business_category_id)!.category_name, category_source: "SAME_DESCRIPTION", business_category_rule_id: null, reason: "The same description was put in this category before." };
      }
      for (const [pattern, name, kind] of KEYWORDS) {
        if (kind !== type || !pattern.test(description)) continue;
        const category = usable.find((c) => c.category_name.toLowerCase() === name.toLowerCase() && c.category_type === type);
        if (category) {
          return { item_id: id, business_category_id: category.business_category_id, category_name: category.category_name, category_source: "AI_SUGGESTION", business_category_rule_id: null, reason: `"${description.slice(0, 40)}" reads like ${name.toLowerCase()}.` };
        }
      }
      return { item_id: id, business_category_id: null, category_name: null, category_source: null, business_category_rule_id: null, reason: "Nothing fits well enough to suggest." };
    }),
  };
}

// ---- Statement capture ----

const SAMPLE_ROWS: [day: number, description: string, usd: number, ref: string][] = [
  [1, "CASH DEPOSIT BKK1 TAKINGS", 1180, "FT58210"],
  [2, "STOCK PURCHASE ANGKOR BEVERAGE DISTRIBUTORS", -760, "FT58224"],
  [3, "KHQR SETTLEMENT 7781", 420.35, "QR778104"],
  [4, "TRF TO CITY POWER & WATER", -212.4, "FT58251"],
  [5, "INCOMING TRANSFER FROM GOLDEN LOTUS CAFE", 145, "FT58262"],
  [6, "ATM WITHDRAWAL 0042", -100, "ATM0042"],
  [7, "POS PURCHASE OFFICE MART", -27.8, "POS3391"],
  [8, "MONTHLY ACCOUNT FEE", -3, "FEE0001"],
];

function capture(ctx: Ctx) {
  const file = ctx.form?.get("file");
  if (!file || typeof file === "string") throw invalid("Choose a statement file.", { file: "REQUIRED" });
  const name = file instanceof File ? file.name : "statement";
  const currency: Currency = /khr|riel/i.test(name) ? "KHR" : "USD";
  const today = dateAgo(0);
  const month = today.slice(0, 7);
  const lastDay = Number(today.slice(8, 10));
  let balance = fromUsd(12_480, currency);
  const opening = balance;
  let income = 0;
  let expense = 0;
  const transactions = SAMPLE_ROWS.map(([day, description, usd, ref], index) => {
    const amount = fromUsd(Math.abs(usd), currency);
    const type = usd < 0 ? "EXPENSE" : "INCOME";
    balance = roundFor(currency, balance + (usd < 0 ? -amount : amount));
    if (usd < 0) expense += amount;
    else income += amount;
    const shaky = index === 6;
    return {
      line_index: index,
      transaction_date: `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`,
      transaction_time: `${String(8 + index).padStart(2, "0")}:15`,
      description,
      reference_number: ref,
      transaction_type: type,
      original_amount: money(amount, currency),
      original_currency: null,
      balance_after: money(balance, currency),
      balance_verified: !shaky,
      confidence: shaky ? 0.64 : 0.97,
      issues: shaky ? [{ code: "LOW_CONFIDENCE", severity: "WARNING", message: "The amount was hard to read; check it against the statement.", field: "original_amount" }] : [],
    };
  });
  return {
    review_status: "NEEDS_REVIEW",
    engine: "demo-statement-reader",
    ocr_model: "demo-ocr-1",
    currency: null,
    opening_balance: money(opening, currency),
    closing_balance: money(balance, currency),
    balance_check: "BALANCED",
    total_income: money(income, currency),
    total_expense: money(expense, currency),
    transactions,
    issues: [],
    raw_lines: transactions.map((t) => `${t.transaction_date} ${t.description} ${t.original_amount}`),
  };
}

const tidy = (text: string) =>
  text
    .toLowerCase()
    .split(/\s+/)
    .map((word, i) => (/\d/.test(word) || word === "khqr" || word === "atm" || word === "pos" || word === "bkk1" ? word.toUpperCase() : i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");

function cleanup(ctx: Ctx) {
  const rows = (Array.isArray(ctx.body?.transactions) ? ctx.body.transactions : []) as Row[];
  const seen = new Map<string, string>();
  let strong = 0;
  const transactions = rows.map((row, index) => {
    const rowId = row.row_id ?? `row-${index + 1}`;
    const description = String(row.description ?? "");
    const party = /(?:from|to)\s+(.+)$/i.exec(description)?.[1] ?? null;
    const key = `${row.transaction_date}|${row.original_amount}|${description.toLowerCase()}`;
    const earlier = seen.get(key);
    if (earlier) strong++;
    else seen.set(key, rowId);
    return {
      row_id: rowId,
      original: { ...row, row_id: undefined },
      description: tidy(description),
      counterparty_name: party ? tidy(party) : null,
      payment_method: /khqr/i.test(description) ? "KHQR" : /pos|card/i.test(description) ? "CARD" : /atm|cash/i.test(description) ? "CASH" : null,
      duplicate: earlier ? { duplicate_of: earlier, strength: "STRONG", evidence: "Same date, amount and description as an earlier row." } : null,
      issues: row.issues ?? [],
    };
  });
  return { review_status: "NEEDS_REVIEW", transactions, strong_duplicates: strong, possible_duplicates: 0 };
}

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(`${a.slice(0, 10)}T00:00:00Z`) - Date.parse(`${b.slice(0, 10)}T00:00:00Z`)) / 86_400_000;

/** A posted record of the account with this signed amount within 3 days, that no line holds yet */
function candidateFor(state: BankingState, accountId: string, date: string, amount: number, taken: Set<string>) {
  return state.transactions
    .filter((t) => t.financial_account_id === accountId && t.status !== "REVERSED" && !taken.has(t.transaction_id))
    .filter((t) => Math.abs((t.transaction_type === "EXPENSE" ? -t.original_amount : t.original_amount) - amount) < 0.005)
    .filter((t) => daysBetween(t.transaction_date, date) <= 3)
    .sort((a, b) => daysBetween(a.transaction_date, date) - daysBetween(b.transaction_date, date))[0];
}

const heldIds = (state: BankingState) =>
  new Set(state.lines.flatMap((l) => [l.matched_transaction_id, l.suggestion_status === "PENDING" ? l.suggested_transaction_id : null]).filter((id): id is string => !!id));

function validate(ctx: Ctx) {
  const state = bankingState(ctx.db);
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  const accountId = String((body.account as Record<string, unknown> | undefined)?.financial_account_id ?? "");
  const rows = (Array.isArray(body.rows) ? body.rows : []) as Row[];
  const taken = heldIds(state);
  const existing = state.lines.filter((l) => l.financial_account_id === accountId);
  const counts = { invalid: 0, duplicated: 0, inconsistent: 0, matched: 0, unmatched: 0 };
  const out = rows.map((row, index) => {
    const rowId = row.row_id ?? `row-${index + 1}`;
    const raw = Number(row.original_amount);
    const date = String(row.transaction_date ?? "");
    if (!row.transaction_type || !Number.isFinite(raw) || raw === 0 || !/^\d{4}-\d{2}-\d{2}/.test(date)) {
      counts.invalid++;
      return { row_id: rowId, label: "INVALID", can_post: false, match: null, candidates: [], duplicate: null, issues: [{ code: "UNREADABLE", severity: "BLOCKING", message: "The date, amount or direction couldn't be read." }] };
    }
    const amount = row.transaction_type === "EXPENSE" ? -Math.abs(raw) : Math.abs(raw);
    const twin = existing.find((l) => l.transaction_date === date.slice(0, 10) && Math.abs(l.amount - amount) < 0.005 && l.description.toLowerCase() === String(row.description ?? "").toLowerCase());
    if (twin) {
      counts.duplicated++;
      return { row_id: rowId, label: "DUPLICATED", can_post: false, match: null, candidates: [], duplicate: { line_id: twin.bank_transaction_id, import_job_id: twin.import_job_id }, issues: [] };
    }
    const tx = accountId ? candidateFor(state, accountId, date, amount, taken) : undefined;
    if (tx) {
      taken.add(tx.transaction_id);
      counts.matched++;
      return {
        row_id: rowId,
        label: "MATCHED",
        can_post: true,
        match: { kind: "TRANSACTION", record_id: tx.transaction_id, level: tx.transaction_date === date.slice(0, 10) ? "STRONG" : "POSSIBLE", amount_difference: "0.00", date_difference_days: daysBetween(tx.transaction_date, date), is_draft: tx.status === "DRAFT", is_transfer: false, partial_payment: false, matched_on: ["amount", "date"], selected_by_reviewer: false },
        candidates: [],
        duplicate: null,
        issues: [],
      };
    }
    counts.unmatched++;
    return { row_id: rowId, label: "UNMATCHED", can_post: true, match: null, candidates: [], duplicate: null, issues: [] };
  });
  return {
    review_status: "NEEDS_REVIEW",
    account_issues: [],
    data_warnings: [],
    bank_imports_without_lines: [],
    rows: out,
    counts,
    postable_rows: out.filter((row) => row.can_post).length,
  };
}

function submit(ctx: Ctx) {
  const state = bankingState(ctx.db);
  const accountId = String(ctx.body?.financial_account_id ?? "");
  const input = (Array.isArray(ctx.body?.lines) ? ctx.body.lines : []) as Record<string, unknown>[];
  const account = findAccount(state, accountId);
  if (!accountInScope(ctx, account)) throw notFound("Account");
  if (!account.is_active) throw conflict("ACCOUNT_INACTIVE", "This account is turned off.");
  if (input.length === 0) throw invalid("There are no lines to save.", { lines: "REQUIRED" });
  const rows = input
    .map((l) => ({
      date: String(l.transaction_date ?? "").slice(0, 10),
      description: String(l.description ?? "").trim(),
      amount: roundFor(account.currency, Number(l.amount)),
      reference: l.reference_number ? String(l.reference_number) : null,
      balance: l.balance === null || l.balance === undefined || !Number.isFinite(Number(l.balance)) ? null : Number(l.balance),
    }))
    .filter((l) => /^\d{4}-\d{2}-\d{2}$/.test(l.date) && Number.isFinite(l.amount) && l.amount !== 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (rows.length === 0) throw invalid("None of the lines has a date and an amount.", { lines: "INVALID" });
  if (rows.some((l) => l.date > dateAgo(0))) throw invalid("A statement line can't be in the future.", { lines: "FUTURE_DATE" });
  const month = rows[0].date.slice(0, 7);
  const { from, to } = monthBounds(month);
  const closed = state.reconciliations.find((r) => r.financial_account_id === accountId && r.period_start.slice(0, 7) === month && (r.status === "SIGNED_OFF" || r.status === "SUBMITTED"));
  if (closed) throw conflict("PERIOD_LOCKED", "This month is already reconciled for this account.");

  const importId = newId();
  const existing = state.lines.filter((l) => l.financial_account_id === accountId);
  const taken = heldIds(state);
  let duplicates = 0;
  let suggestions = 0;
  const lines: StatementLine[] = rows.map((row) => {
    const duplicate = existing.some((l) => l.transaction_date === row.date && Math.abs(l.amount - row.amount) < 0.005 && l.description.toLowerCase() === row.description.toLowerCase());
    if (duplicate) duplicates++;
    const tx = duplicate ? undefined : candidateFor(state, accountId, row.date, row.amount, taken);
    if (tx) {
      taken.add(tx.transaction_id);
      suggestions++;
    }
    return {
      bank_transaction_id: newId(),
      import_job_id: importId,
      financial_account_id: accountId,
      transaction_date: row.date,
      description: row.description || "Statement line",
      amount: row.amount,
      reference_number: row.reference,
      balance: row.balance,
      currency: account.currency,
      reconciliation_status: "UNMATCHED",
      suggestion_status: tx ? "PENDING" : null,
      suggested_transaction_id: tx?.transaction_id ?? null,
      matched_transaction_id: null,
      is_exception: false,
      exception_note: null,
      is_duplicate: duplicate,
      is_excluded: duplicate,
      business_category_id: null,
    };
  });
  // Lines without a printed balance get one counted from the first that has it, else from the books
  const firstKnown = lines.findIndex((l) => l.balance !== null);
  let running = firstKnown >= 0 ? lines[firstKnown].balance! - lines.slice(0, firstKnown + 1).reduce((s, l) => s + l.amount, 0) : 0;
  for (const l of lines) {
    running = roundFor(account.currency, running + l.amount);
    if (l.balance === null && firstKnown >= 0) l.balance = running;
  }
  state.lines.push(...lines);
  state.imports.push({ import_job_id: importId, financial_account_id: accountId, period_start: from, period_end: to, received_at: isoNow(), file: null, created_by_user_id: ctx.user.user_id });
  return { import_job_id: importId, records_total: lines.length, duplicates, suggestions };
}

export function registerAi(r: Router) {
  r.post("/ai/categories/suggest", suggest);
  r.post("/ai/import/capture", capture);
  r.post("/ai/import/cleanup", cleanup);
  r.post("/ai/import/validate", validate);
  r.post("/ai/import/submit", submit);
}
