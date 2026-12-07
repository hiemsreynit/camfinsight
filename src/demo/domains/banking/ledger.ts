import "server-only";

import { conflict, forbidden, invalid, notFound, paginate, search, sortRows } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { isoNow, newId } from "../../core/util";
import { FIN_CATEGORY } from "../../seed/core";
import {
  type AccountType,
  type BankAccount,
  type CategoryRule,
  type Currency,
  type MatchType,
  accountInScope,
  bankingState,
  bookBalance,
  categoryKind,
  findCategory,
  scopeOf,
  toUsd,
} from "./state";
import { accountView, findAccount, findTx, reconOfImport, reconciledIds, ruleMatches, ruleView, txView } from "./views";

/** Accounts, transactions and category rules (`/bank-statements/accounts|transactions|category-rules`). */

const ACCOUNT_TYPES: AccountType[] = ["CASH_TILL", "BANK_ACCOUNT", "MOBILE_WALLET"];
const MATCH_TYPES: MatchType[] = ["CONTAINS", "STARTS_WITH", "EQUALS"];
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function accountInput(ctx: Ctx, existing?: BankAccount) {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  const name = String(body.account_name ?? "").trim();
  const type = String(body.account_type ?? existing?.account_type ?? "") as AccountType;
  const currency = String(body.currency ?? existing?.currency ?? "") as Currency;
  const fields: Record<string, string> = {};
  if (!name) fields.account_name = "REQUIRED";
  else if (name.length > 50) fields.account_name = "TOO_LONG";
  if (!ACCOUNT_TYPES.includes(type)) fields.account_type = "REQUIRED";
  if (currency !== "USD" && currency !== "KHR") fields.currency = "REQUIRED";
  if (Object.keys(fields).length > 0) throw invalid("Check the highlighted fields.", fields);
  const businessWide = body.is_business_wide === true || !body.branch_id;
  let branch = businessWide ? null : String(body.branch_id);
  if (ctx.user.role_name === "BRANCH_MANAGER") branch = ctx.user.branch_id;
  if (branch && !ctx.db.core.branches.some((b) => b.branch_id === branch)) throw invalid("Choose a branch.", { branch_id: "REQUIRED" });
  if (type === "CASH_TILL" && !branch) throw invalid("A cash till belongs to a branch.", { branch_id: "REQUIRED" });
  const starting = body.starting_balance === undefined || body.starting_balance === null ? undefined : Number(body.starting_balance);
  if (starting !== undefined && !Number.isFinite(starting)) throw invalid("The opening balance must be a number.", { starting_balance: "INVALID" });
  return { name, type, currency, branch, starting };
}

function checkUnique(accounts: BankAccount[], input: { name: string; type: AccountType; currency: Currency; branch: string | null }, self?: BankAccount) {
  // Renaming one half of a till: its other half still has the old name for a moment
  const skip = (a: BankAccount) =>
    a === self || (!!self && self.account_type === "CASH_TILL" && a.account_type === "CASH_TILL" && a.branch_id === self.branch_id && norm(a.account_name) === norm(self.account_name));
  for (const other of accounts) {
    if (skip(other) || norm(other.account_name) !== norm(input.name)) continue;
    // The two halves (USD and KHR) of one till share its name
    const tillHalf = input.type === "CASH_TILL" && other.account_type === "CASH_TILL" && other.branch_id === input.branch && other.currency !== input.currency;
    if (!tillHalf) throw conflict("ACCOUNT_NAME_TAKEN", "Another account already has this name.");
  }
  if (input.type === "CASH_TILL") {
    const clash = accounts.find((a) => !skip(a) && a.account_type === "CASH_TILL" && a.branch_id === input.branch && (norm(a.account_name) !== norm(input.name) || a.currency === input.currency));
    if (clash) throw conflict("TILL_EXISTS", "This branch already has a cash till.");
  }
}

function registerAccounts(r: Router) {
  r.get("/bank-statements/accounts", (ctx) => {
    const state = bankingState(ctx.db);
    const status = ctx.query.get("status");
    return state.accounts
      .filter((a) => accountInScope(ctx, a, ctx.query.get("branchId")))
      .filter((a) => (status === "ACTIVE" ? a.is_active : status === "INACTIVE" ? !a.is_active : true))
      .map((a) => accountView(state, a));
  });

  r.get("/bank-statements/accounts/summary", (ctx) => {
    const state = bankingState(ctx.db);
    const scope = scopeOf(ctx, ctx.query.get("branchId"));
    const accounts = state.accounts.filter((a) => a.is_active && (!scope || a.branch_id === scope));
    const totals: Record<string, number> = { CASH_TILL: 0, BANK_ACCOUNT: 0, MOBILE_WALLET: 0 };
    let usd = 0;
    let khr = 0;
    for (const a of accounts) {
      const balance = bookBalance(state, a);
      totals[a.account_type] = Math.round((totals[a.account_type] + toUsd(balance, a.currency)) * 100) / 100;
      if (a.currency === "USD") usd += balance;
      else khr += balance;
    }
    const ids = new Set(accounts.map((a) => a.financial_account_id));
    const uncategorised = state.transactions.filter(
      (t) => t.status === "POSTED" && t.business_category_id === FIN_CATEGORY.uncategorised && (!scope || t.branch_id === scope),
    ).length;
    const unreconciled = state.lines.filter(
      (l) => ids.has(l.financial_account_id) && !l.is_excluded && l.reconciliation_status !== "MATCHED" && reconOfImport(state, l.import_job_id)?.status !== "SIGNED_OFF",
    ).length;
    return {
      total_cash_usd: Math.round(Object.values(totals).reduce((s, v) => s + v, 0) * 100) / 100,
      totals_by_type: totals,
      usd_accounts_total: Math.round(usd * 100) / 100,
      khr_accounts_total: Math.round(khr),
      uncategorized_transactions: uncategorised,
      unreconciled_lines: unreconciled,
    };
  });

  r.get("/bank-statements/accounts/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const account = findAccount(state, ctx.params.id);
    if (!accountInScope(ctx, account)) throw notFound("Account");
    return accountView(state, account);
  });

  r.post("/bank-statements/accounts", (ctx) => {
    const state = bankingState(ctx.db);
    const input = accountInput(ctx);
    checkUnique(state.accounts, input);
    const account: BankAccount = {
      financial_account_id: newId(),
      account_name: input.name,
      account_type: input.type,
      currency: input.currency,
      starting_balance: input.starting ?? 0,
      is_business_wide: input.branch === null,
      is_active: true,
      branch_id: input.branch,
      created_at: isoNow(),
    };
    state.accounts.push(account);
    return accountView(state, account);
  });

  r.put("/bank-statements/accounts/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const account = findAccount(state, ctx.params.id);
    if (!accountInScope(ctx, account)) throw notFound("Account");
    const input = accountInput(ctx, account);
    checkUnique(state.accounts, { ...input, type: account.account_type, currency: account.currency }, account);
    account.account_name = input.name;
    account.branch_id = account.account_type === "CASH_TILL" ? (input.branch ?? account.branch_id) : input.branch;
    account.is_business_wide = account.branch_id === null;
    if (input.starting !== undefined) account.starting_balance = input.starting;
    return accountView(state, account);
  });

  const setActive = (active: boolean) => (ctx: Ctx) => {
    const state = bankingState(ctx.db);
    const account = findAccount(state, ctx.params.id);
    if (!accountInScope(ctx, account)) throw notFound("Account");
    if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can do this.");
    account.is_active = active;
    return accountView(state, account);
  };
  r.patch("/bank-statements/accounts/:id/deactivate", setActive(false));
  r.patch("/bank-statements/accounts/:id/activate", setActive(true));
}

function registerTransactions(r: Router) {
  r.get("/bank-statements/transactions", (ctx) => {
    const { db, query } = ctx;
    const state = bankingState(db);
    const scope = scopeOf(ctx, query.get("branchId"));
    const f = (key: string) => query.get(key) || null;
    const account = f("financialAccountId");
    const type = f("transactionType");
    const status = f("status");
    const source = f("source");
    const categoryId = f("businessCategoryId");
    const categoryType = f("categoryType");
    const categorySource = f("categorySource");
    const from = f("from");
    const to = f("to");
    let rows = state.transactions.filter((t) => {
      if (scope && t.branch_id !== scope) return false;
      if (account && t.financial_account_id !== account) return false;
      if (type && t.transaction_type !== type) return false;
      if (status && t.status !== status) return false;
      if (source && t.source !== source) return false;
      if (categoryId && t.business_category_id !== categoryId) return false;
      if (categorySource && t.category_source !== categorySource) return false;
      if (from && t.transaction_date < from.slice(0, 10)) return false;
      if (to && t.transaction_date > to.slice(0, 10)) return false;
      if (categoryType) {
        const cat = findCategory(db, t.business_category_id);
        if (!cat || categoryKind(cat) !== categoryType) return false;
      }
      return true;
    });
    rows = search(rows, query.get("search"), ["description", "counterparty_name", "reference_number"]);
    rows = [...rows].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at));
    rows = sortRows(rows, query);
    const page = paginate(rows, query);
    const reconciled = reconciledIds(state);
    return { ...page, items: page.items.map((t) => txView(db, state, t, reconciled)) };
  });

  r.post("/bank-statements/transactions/categorize", (ctx) => {
    const state = bankingState(ctx.db);
    const ids: unknown = ctx.body?.transaction_ids;
    const categoryId = String(ctx.body?.business_category_id ?? "");
    const category = findCategory(ctx.db, categoryId);
    if (!Array.isArray(ids) || ids.length === 0) throw invalid("Choose at least one transaction.", { transaction_ids: "REQUIRED" });
    if (!category) throw invalid("Choose a category.", { business_category_id: "REQUIRED" });
    if (!category.is_active) throw invalid("This category is turned off.", { business_category_id: "INACTIVE" });
    let count = 0;
    for (const id of ids) {
      const tx = state.transactions.find((t) => t.transaction_id === id);
      if (!tx || tx.status === "REVERSED") continue;
      if (ctx.user.role_name === "BRANCH_MANAGER" && tx.branch_id !== ctx.user.branch_id) continue;
      tx.business_category_id = category.category_id;
      tx.category_source = "MANUAL";
      count++;
    }
    return count;
  });

  const inScope = (ctx: Ctx) => {
    const tx = findTx(bankingState(ctx.db), ctx.params.id);
    const scope = scopeOf(ctx);
    if (scope && tx.branch_id !== scope) throw notFound("Transaction");
    return tx;
  };

  r.get("/bank-statements/transactions/:id", (ctx) => txView(ctx.db, bankingState(ctx.db), inScope(ctx)));

  r.delete("/bank-statements/transactions/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const tx = inScope(ctx);
    if (tx.status !== "DRAFT") throw conflict("NOT_A_DRAFT", "Only a draft can be deleted. Reverse a posted record instead.");
    state.transactions = state.transactions.filter((t) => t !== tx);
    return null;
  });

  r.post("/bank-statements/transactions/:id/post", (ctx) => {
    const tx = inScope(ctx);
    if (tx.status !== "DRAFT") throw conflict("NOT_A_DRAFT", "This record is already posted.");
    tx.status = "POSTED";
    return txView(ctx.db, bankingState(ctx.db), tx);
  });

  r.post("/bank-statements/transactions/:id/reverse", (ctx) => {
    const state = bankingState(ctx.db);
    const tx = inScope(ctx);
    const reason = String(ctx.body?.reason ?? "").trim();
    if (!reason) throw invalid("Say why this record is reversed.", { reason: "REQUIRED" });
    if (reason.length > 500) throw invalid("Keep the reason under 500 characters.", { reason: "TOO_LONG" });
    if (tx.status !== "POSTED") throw conflict("NOT_POSTED", "Only a posted record can be reversed.");
    const holders = state.lines.filter((l) => l.matched_transaction_id === tx.transaction_id || l.suggested_transaction_id === tx.transaction_id);
    if (holders.some((l) => l.matched_transaction_id === tx.transaction_id && reconOfImport(state, l.import_job_id)?.status === "SIGNED_OFF")) {
      throw conflict("PERIOD_LOCKED", "This record is in a signed-off month. Reopen the month to reverse it.");
    }
    for (const l of holders) {
      if (l.matched_transaction_id === tx.transaction_id) {
        l.matched_transaction_id = null;
        l.reconciliation_status = "UNMATCHED";
      }
      if (l.suggested_transaction_id === tx.transaction_id) {
        l.suggested_transaction_id = null;
        l.suggestion_status = null;
      }
    }
    tx.status = "REVERSED";
    tx.reversal_reason = reason;
    tx.reversed_at = isoNow();
    tx.reversed_by_user_id = ctx.user.user_id;
    return txView(ctx.db, state, tx);
  });
}

function ruleInput(ctx: Ctx) {
  const body = (ctx.body ?? {}) as Record<string, unknown>;
  const match_type = String(body.match_type ?? "CONTAINS") as MatchType;
  const match_text = String(body.match_text ?? "").trim();
  const category = findCategory(ctx.db, String(body.business_category_id ?? ""));
  const fields: Record<string, string> = {};
  if (!MATCH_TYPES.includes(match_type)) fields.match_type = "REQUIRED";
  if (!match_text) fields.match_text = "REQUIRED";
  else if (match_text.length > 100) fields.match_text = "TOO_LONG";
  if (!category) fields.business_category_id = "REQUIRED";
  else if (category.is_system) fields.business_category_id = "SYSTEM";
  if (Object.keys(fields).length > 0) throw invalid("Check the highlighted fields.", fields);
  return { match_type, match_text, business_category_id: category!.category_id, apply: body.apply_to_existing === true };
}

/** Puts uncategorised records that a rule matches into its category; answers how many */
function applyRule(ctx: Ctx, rule: CategoryRule): number {
  const state = bankingState(ctx.db);
  let count = 0;
  for (const tx of state.transactions) {
    if (tx.status === "REVERSED" || tx.business_category_id !== FIN_CATEGORY.uncategorised) continue;
    if (!ruleMatches(rule, tx.description) && !(tx.counterparty_name && ruleMatches(rule, tx.counterparty_name))) continue;
    tx.business_category_id = rule.business_category_id;
    tx.category_source = "RULE_BASED";
    count++;
  }
  rule.applied_count += count;
  return count;
}

function registerRules(r: Router) {
  r.get("/bank-statements/category-rules", (ctx) =>
    [...bankingState(ctx.db).rules].sort((a, b) => b.created_at.localeCompare(a.created_at)).map((rule) => ruleView(ctx.db, rule)),
  );

  r.post("/bank-statements/category-rules", (ctx) => {
    const state = bankingState(ctx.db);
    const input = ruleInput(ctx);
    if (state.rules.some((rule) => norm(rule.match_text) === norm(input.match_text))) {
      throw conflict("RULE_EXISTS", `There is already a rule for "${input.match_text}".`);
    }
    const rule: CategoryRule = {
      business_category_rule_id: newId(),
      match_type: input.match_type,
      match_text: input.match_text,
      business_category_id: input.business_category_id,
      is_active: true,
      created_by_user_id: ctx.user.user_id,
      created_at: isoNow(),
      applied_count: 0,
    };
    state.rules.push(rule);
    if (input.apply) applyRule(ctx, rule);
    return ruleView(ctx.db, rule);
  });

  const findRule = (ctx: Ctx) => {
    const rule = bankingState(ctx.db).rules.find((x) => x.business_category_rule_id === ctx.params.id);
    if (!rule) throw notFound("Rule");
    return rule;
  };

  r.put("/bank-statements/category-rules/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const rule = findRule(ctx);
    const input = ruleInput(ctx);
    if (state.rules.some((x) => x !== rule && norm(x.match_text) === norm(input.match_text))) {
      throw conflict("RULE_EXISTS", `There is already a rule for "${input.match_text}".`);
    }
    rule.match_type = input.match_type;
    rule.match_text = input.match_text;
    rule.business_category_id = input.business_category_id;
    if (input.apply && rule.is_active) applyRule(ctx, rule);
    return ruleView(ctx.db, rule);
  });

  r.delete("/bank-statements/category-rules/:id", (ctx) => {
    const state = bankingState(ctx.db);
    const rule = findRule(ctx);
    state.rules = state.rules.filter((x) => x !== rule);
    return null;
  });

  r.patch("/bank-statements/category-rules/:id/activate", (ctx) => {
    const rule = findRule(ctx);
    rule.is_active = true;
    return ruleView(ctx.db, rule);
  });
  r.patch("/bank-statements/category-rules/:id/deactivate", (ctx) => {
    const rule = findRule(ctx);
    rule.is_active = false;
    return ruleView(ctx.db, rule);
  });
}

export function registerLedger(r: Router) {
  registerAccounts(r);
  registerTransactions(r);
  registerRules(r);
}
