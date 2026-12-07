import { formatList, formatTime } from "@/lib/format";
import { paginate } from "@/lib/page-size";
import type { Currency, FinancialAccountRow } from "@/lib/types/financial-accounts";
import {
  activateBankAccountAction,
  categorizeTransactionsAction,
  createBankAccountAction,
  createCategoryRuleAction,
  deactivateBankAccountAction,
  toggleCategoryRuleAction,
  updateBankAccountAction,
} from "./actions";
import { common, exportFile, fill, m } from "./content";
import { NOW, recategorise, toggleRule, type BankingRows } from "./banking-rows";
import {
  accountIdsOf,
  branchName,
  fail,
  forbidden,
  inScope,
  invalid,
  invalidState,
  notFound,
  ok,
  readGuard,
  scopedUnits,
  toAccount,
  tooLong,
  unitById,
  userName,
  withRemote,
  writeGuard,
  type AccountDto,
  type Env,
  type Result,
} from "./banking-env";
import {
  ACCOUNT_NAME_MAX,
  convert,
  currentMonth,
  decimalsOf,
  amountOf,
  byCount,
  isLockedStatus,
  isResolved,
  lastDayOf,
  monthLabel,
  monthName,
  monthStart,
  normalise,
  previousMonth,
  roundHalfUp,
  sortUnits,
  sumAmounts,
  todayIso,
  validateAccountForm,
  characterCount,
  MAX_RULE_TEXT,
  type AccountFormValues,
  type AccountUnit,
} from "./rules";

export * from "./banking-env";
export * from "./banking-service-imports";

const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The balance of an account row at the end of a day: its opening plus every transaction up to then */
function balanceAt(rows: BankingRows, account: FinancialAccountRow, date: string): number {
  return sumAmounts([account.opening_balance, ...rows.transactions.filter((t) => t.financial_account_id === account.financial_account_id && t.transaction_date <= date).map((t) => t.amount)], account.currency);
}

export type Total = { amount: number | null; other_currency_amount: number | null; per_currency: { USD: number; KHR: number }; account_count: number; providers: string[] };

export type OverviewData = {
  exchange_rate: number | null;
  totals: { total: Total; bank: Total; till: Total } | null;
  active_accounts: number;
  deactivated_accounts: number;
  updated_at: string;
  series: { date: string; amount: number | null }[] | null;
  accounts: AccountDto[];
};

export function getOverview(env: Env, q: { branch_id?: string | null; display_currency?: Currency; range_days?: number }): Result<OverviewData | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const display: Currency = q.display_currency ?? "USD";
  const range = q.range_days ?? 31;
  if (display !== "USD" && display !== "KHR") return invalid({ display_currency: "M55" });
  if (![7, 31, 90].includes(range)) return invalid({ range_days: "M55" });
  const owner = env.caller.is_owner;
  const units = scopedUnits(env, q.branch_id);
  const active = units.filter((u) => u.head.is_active);
  const rate = env.rate;

  const totalOf = (list: AccountUnit[]): Total => {
    const per = { USD: 0, KHR: 0 };
    for (const unit of list) for (const row of unit.rows) per[row.currency] = sumAmounts([per[row.currency], row.current_balance], row.currency);
    const other: Currency = display === "USD" ? "KHR" : "USD";
    const ownPart = per[display];
    const otherPart = convert(per[other], other, display, rate);
    const amount = otherPart === null ? (per[other] === 0 ? ownPart : null) : sumAmounts([ownPart, otherPart], display);
    const inOther = amount === null ? null : convert(amount, display, other, rate);
    return {
      amount,
      other_currency_amount: inOther,
      per_currency: per,
      account_count: list.length,
      providers: [...new Set(list.map((u) => u.head.provider).filter((p): p is NonNullable<typeof p> => p !== null))].map((p) => (p === "ABA" ? "ABA" : p === "ACLEDA" ? "ACLEDA" : "Wing")),
    };
  };

  let latest = "";
  const ids = new Set(units.flatMap(accountIdsOf));
  for (const imp of env.rows.imports) if (ids.has(imp.financial_account_id) && imp.imported_at && imp.imported_at > latest) latest = imp.imported_at;
  for (const line of env.rows.lines) {
    if (line.categorised_at && line.categorised_at > latest) {
      const imp = env.rows.imports.find((i) => i.statement_import_id === line.statement_import_id);
      if (imp && ids.has(imp.financial_account_id)) latest = line.categorised_at;
    }
  }

  const series: OverviewData["series"] = owner ? [] : null;
  if (series && rate !== null) {
    const today = todayIso();
    for (let i = range - 1; i >= 0; i--) {
      const date = addDays(today, -i);
      let usdTotal = 0;
      let khrTotal = 0;
      for (const unit of active) {
        for (const row of unit.rows) {
          if (row.currency === "USD") usdTotal += balanceAt(env.rows, row, date);
          else khrTotal += balanceAt(env.rows, row, date);
        }
      }
      const own = display === "USD" ? usdTotal : khrTotal;
      const otherConv = display === "USD" ? convert(khrTotal, "KHR", "USD", rate) : convert(usdTotal, "USD", "KHR", rate);
      const otherRaw = display === "USD" ? khrTotal : usdTotal;
      series.push({ date, amount: otherConv === null ? (otherRaw === 0 ? own : null) : roundHalfUp(own + otherConv, decimalsOf(display)) });
    }
  }

  const sorted = sortUnits(units);
  const data: OverviewData = {
    exchange_rate: rate,
    totals: owner
      ? {
          total: totalOf(active),
          // A bank account and a mobile wallet are one kind of account to the owner
          bank: totalOf(active.filter((u) => u.head.account_type !== "CASH_TILL")),
          till: totalOf(active.filter((u) => u.head.account_type === "CASH_TILL")),
        }
      : null,
    active_accounts: active.length,
    deactivated_accounts: units.length - active.length,
    updated_at: latest || NOW,
    series,
    accounts: (owner ? sorted.filter((u) => u.head.is_active).slice(0, 6) : sorted.filter((u) => u.head.is_active)).map((u) => toAccount(env, u)),
  };
  return ok(data);
}

export type AttentionKind = "UNCATEGORISED" | "AWAITING_SIGN_OFF" | "RETURNED" | "UNMATCHED_48H" | "TILL_COUNT";
export type AttentionItem = {
  kind: AttentionKind;
  financial_account_id: string | null;
  account_name: string | null;
  branch_name: string | null;
  period_month: string | null;
  count: number;
  statement_import_id: string | null;
  returned_by_name: string | null;
  manager_name: string | null;
  submitted_at: string | null;
  title: string;
  text: string;
};

export function getNeedsAttention(env: Env, q: { branch_id?: string | null } = {}): Result<AttentionItem[] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const { rows, caller } = env;
  const units = scopedUnits(env, q.branch_id);
  const items: AttentionItem[] = [];
  const blank = { returned_by_name: null, manager_name: null, submitted_at: null, statement_import_id: null, period_month: null, branch_name: null } as const;
  const importOfRec = (recId: string) => rows.imports.find((i) => i.reconciliation_id === recId)?.statement_import_id ?? null;

  for (const unit of sortUnits(units)) {
    const ids = accountIdsOf(unit);
    if (unit.head.account_type === "CASH_TILL") continue;
    const open = rows.imports.filter((i) => ids.includes(i.financial_account_id) && i.import_status !== "FAILED" && i.import_status !== "COMPLETED");
    const months = [...new Set(open.map((i) => i.period_month))].sort();
    for (const month of months) {
      const imp = open.find((i) => i.period_month === month)!;
      const count = rows.lines.filter((l) => l.statement_import_id === imp.statement_import_id && !l.is_duplicate && l.transaction_category_id === null).length;
      if (count === 0) continue;
      items.push({
        ...blank,
        kind: "UNCATEGORISED",
        financial_account_id: unit.id,
        account_name: unit.head.account_name,
        branch_name: branchName(env, unit.head.branch_id),
        period_month: month,
        statement_import_id: imp.statement_import_id,
        count,
        title: byCount(count, fill(m.M35Uncategorised, { count }), m.M74Uncategorised),
        text: fill(m.M75Statement, { account: unit.head.account_name, month: monthName(month) }),
      });
    }
  }

  for (const rec of rows.reconciliations) {
    const account = rows.accounts.find((a) => a.financial_account_id === rec.financial_account_id);
    if (!account || !units.some((u) => accountIdsOf(u).includes(account.financial_account_id)) || rec.status !== "RETURNED" || rec.submitted_by !== caller.user_id) continue;
    const imp = rows.imports.find((i) => i.reconciliation_id === rec.reconciliation_id);
    const toFix = imp ? rows.lines.filter((l) => l.statement_import_id === imp.statement_import_id && !l.is_duplicate && l.review_status !== "FIXED").length : 0;
    items.push({
      ...blank,
      kind: "RETURNED",
      financial_account_id: account.financial_account_id,
      account_name: account.account_name,
      period_month: rec.period_month,
      statement_import_id: importOfRec(rec.reconciliation_id),
      returned_by_name: userName(env, rec.returned_by),
      count: toFix,
      title: fill(m.M23Title, { owner_name: userName(env, rec.returned_by) ?? "" }),
      text: byCount(toFix, fill(m.M23Text, { account: account.account_name, month: monthName(rec.period_month), count: toFix }), fill(m.M74ToFix, { account: account.account_name, month: monthName(rec.period_month) })),
    });
  }

  if (caller.is_owner) {
    const awaiting = rows.reconciliations
      .filter((r) => r.status === "SUBMITTED")
      .map((r) => ({ rec: r, account: rows.accounts.find((a) => a.financial_account_id === r.financial_account_id)! }))
      .filter(({ account }) => account && units.some((u) => accountIdsOf(u).includes(account.financial_account_id)));
    const byAccount = new Map<string, (typeof awaiting)[number]>();
    for (const entry of awaiting.sort((a, b) => (a.rec.period_month < b.rec.period_month ? -1 : 1))) if (!byAccount.has(entry.account.financial_account_id)) byAccount.set(entry.account.financial_account_id, entry);
    const list = [...byAccount.values()];
    if (list.length > 3) {
      items.push({ ...blank, kind: "AWAITING_SIGN_OFF", financial_account_id: null, account_name: null, count: list.length, title: fill(m.M35AwaitingMany, { count: list.length }), text: formatList(list.map((e) => e.account.account_name)), submitted_at: null });
    } else {
      for (const { rec, account } of list) {
        items.push({
          ...blank,
          kind: "AWAITING_SIGN_OFF",
          financial_account_id: account.financial_account_id,
          account_name: account.account_name,
          period_month: rec.period_month,
          statement_import_id: importOfRec(rec.reconciliation_id),
          count: 1,
          submitted_at: rec.submitted_at,
          title: m.M35Awaiting,
          text: fill(m.M75Submitted, { account: account.account_name, time: rec.submitted_at ? formatTime(rec.submitted_at) : "" }),
        });
      }
    }
  }

  const cutoff = Date.now() - 48 * 3_600_000;
  for (const unit of sortUnits(units)) {
    if (unit.head.account_type === "CASH_TILL") continue;
    const ids = accountIdsOf(unit);
    for (const imp of rows.imports) {
      if (!ids.includes(imp.financial_account_id) || imp.import_status !== "NEEDS_REVIEW" || !imp.imported_at || Date.parse(imp.imported_at) >= cutoff) continue;
      const count = rows.lines.filter((l) => l.statement_import_id === imp.statement_import_id && !l.is_duplicate && l.match_status === "UNMATCHED").length;
      if (count === 0) continue;
      items.push({ ...blank, kind: "UNMATCHED_48H", financial_account_id: unit.id, account_name: unit.head.account_name, period_month: imp.period_month, statement_import_id: imp.statement_import_id, count, title: byCount(count, fill(m.M35Unmatched, { count }), m.M74Unmatched), text: fill(m.M75Statement, { account: unit.head.account_name, month: monthName(imp.period_month) }) });
    }
  }

  return ok(items);
}

export function getCounts(env: Env, q: { branch_id?: string | null } = {}): Result<{ active_accounts: number; uncategorised_lines: number } | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const units = scopedUnits(env, q.branch_id);
  const ids = new Set(units.flatMap(accountIdsOf));
  let uncategorised = 0;
  for (const line of env.rows.lines) {
    if (line.transaction_category_id !== null || line.is_duplicate) continue;
    const imp = env.rows.imports.find((i) => i.statement_import_id === line.statement_import_id);
    const account = imp ? env.rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
    if (imp && account && imp.import_status !== "FAILED" && ids.has(account.financial_account_id)) uncategorised += 1;
  }
  return ok({ active_accounts: units.filter((u) => u.head.is_active).length, uncategorised_lines: uncategorised });
}

export type AccountList = { rows: AccountDto[]; total: number; page: number; page_size: number; active_count: number; deactivated_count: number };

export function getFinancialAccounts(
  env: Env,
  q: { search?: string; account_type?: string; include_inactive?: boolean; branch_id?: string | null; business_wide?: boolean; page?: string | null; size?: string | null } = {},
): Result<AccountList | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  let units = scopedUnits(env, q.business_wide ? undefined : q.branch_id);
  if (env.caller.is_owner && q.business_wide) units = units.filter((u) => u.head.branch_id === null);
  const text = normalise(q.search ?? "");
  if (text) units = units.filter((u) => u.head.account_name.toLowerCase().includes(text));
  // "Bank or wallet" is one filter: it keeps the wallet accounts too
  if (q.account_type) units = units.filter((u) => (q.account_type === "BANK_ACCOUNT" ? u.head.account_type !== "CASH_TILL" : u.head.account_type === q.account_type));
  const active_count = units.filter((u) => u.head.is_active).length;
  const deactivated_count = units.length - active_count;
  const shown = sortUnits(q.include_inactive ? units : units.filter((u) => u.head.is_active));
  const page = q.size === undefined || q.size === null ? { rows: shown, total: shown.length, page: 1, page_size: shown.length || 1 } : paginate(shown, q.page ?? null, q.size);
  return ok({ rows: page.rows.map((u) => toAccount(env, u)), total: page.total, page: page.page, page_size: page.page_size, active_count, deactivated_count });
}

export type AccountBody = AccountFormValues;

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export function postFinancialAccount(env: Env, body: AccountBody): Result<AccountDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const errors = validateAccountForm(body);
  if (Object.keys(errors).length > 0) return invalid(errors as Record<string, never>);
  const name = body.account_name.trim();
  if (env.rows.accounts.some((a) => normalise(a.account_name) === normalise(name))) return fail(409, "ACCOUNT_NAME_TAKEN", m.M16, null);
  const till = body.account_type === "CASH_TILL";
  const branch_id = body.branch_id === "" ? null : body.branch_id;
  if (till && env.rows.accounts.some((a) => a.account_type === "CASH_TILL" && a.branch_id === branch_id)) return fail(409, "TILL_EXISTS", fill(m.M36, { branch_name: branchName(env, branch_id) ?? "" }));
  return withRemote(ok<AccountDto | null>(null, undefined, fill(m.M17, { account_name: name }), 201, "CREATED"), async () => {
    const answer = await createBankAccountAction({
      account_name: name,
      account_type: body.account_type,
      currency: body.currency,
      opening_balance: amountOf(body.opening_balance),
      opening_balance_usd: amountOf(body.opening_balance_usd),
      opening_balance_khr: amountOf(body.opening_balance_khr),
      branch_id,
    });
    if (!answer.ok) return answer;
    if (answer.data.length !== (till ? 2 : 1)) return { ok: false, status: 502, code: "INVALID_RESPONSE", message: "The account API returned an unexpected number of created accounts." };
    return { ok: true };
  });
}

export function patchFinancialAccount(env: Env, id: string, body: { account_name?: string; branch_id?: string | null }): Result<AccountDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  const till = unit.head.account_type === "CASH_TILL";
  const name = (body.account_name ?? unit.head.account_name).trim();
  const branch_id = body.branch_id === undefined ? unit.head.branch_id : body.branch_id === "" ? null : body.branch_id;
  const errors: Record<string, "M14" | "M34" | "M67"> = {};
  if (name === "") errors.account_name = "M14";
  else if (name.length > ACCOUNT_NAME_MAX) errors.account_name = "M34";
  if (till && branch_id === null) errors.branch_id = "M67";
  if (Object.keys(errors).length > 0) return invalid(errors);
  if (env.rows.accounts.some((a) => accountIdsOf(unit).indexOf(a.financial_account_id) < 0 && normalise(a.account_name) === normalise(name))) return fail(409, "ACCOUNT_NAME_TAKEN", m.M16);
  if (branch_id !== unit.head.branch_id) {
    const ids = accountIdsOf(unit);
    const open = env.rows.reconciliations.find((r) => ids.includes(r.financial_account_id) && (r.status === "SUBMITTED" || r.status === "RETURNED" || (r.status === "DRAFT" && env.rows.imports.some((i) => i.reconciliation_id === r.reconciliation_id))));
    if (open) return fail(409, "ACCOUNT_MONTH_OPEN", fill(m.M52, { month: monthLabel(open.period_month) }));
    if (till && env.rows.accounts.some((a) => a.account_type === "CASH_TILL" && a.branch_id === branch_id && a.till_group_id !== unit.id)) return fail(409, "TILL_EXISTS", fill(m.M36, { branch_name: branchName(env, branch_id) ?? "" }));
  }
  const targetIds = accountIdsOf(unit);
  const rows: BankingRows = {
    ...env.rows,
    accounts: env.rows.accounts.map((a) => (targetIds.includes(a.financial_account_id) ? { ...a, account_name: name, branch_id } : a)),
  };
  const next = { ...env, rows };
  return withRemote(ok(toAccount(next, unitById(next, id)!), rows, fill(m.M46Updated, { account: name })), async () => {
    const answer = await updateBankAccountAction(targetIds, {
      account_name: name,
      account_type: unit.head.account_type,
      currency: unit.head.currency,
      branch_id,
    });
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

function setActive(env: Env, id: string, active: boolean): Result<AccountDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  if (unit.head.is_active === active) return invalidState();
  const ids = accountIdsOf(unit);
  const rows: BankingRows = { ...env.rows, accounts: env.rows.accounts.map((a) => (ids.includes(a.financial_account_id) ? { ...a, is_active: active, deactivated_at: active ? null : NOW } : a)) };
  const next = { ...env, rows };
  return withRemote(ok(toAccount(next, unitById(next, id)!), rows, fill(active ? m.M46Reactivated : m.M46Deactivated, { account: unit.head.account_name })), async () => {
    const answer = active ? await activateBankAccountAction(ids) : await deactivateBankAccountAction(ids);
    if (!answer.ok) return answer;
    return { ok: true };
  });
}
export const postDeactivate = (env: Env, id: string) => setActive(env, id, false);
export const postReactivate = (env: Env, id: string) => setActive(env, id, true);

export type AccountDetail = {
  account: AccountDto;
  balance_changes: { currency: Currency; change: number | null }[];
  month: { period_month: string; money_in: number; money_out: number; money_in_change: number | null; money_out_change: number | null } | null;
  unreconciled_lines: number | null;
  month_line_count: number | null;
  last_statement: { period_month: string; imported_at: string | null } | null;
  latest_import_id: string | null;
};

const pct = (now: number, before: number) => (before === 0 ? null : roundHalfUp(((now - before) / Math.abs(before)) * 100, 1));

export function getFinancialAccount(env: Env, id: string): Result<AccountDetail | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  const till = unit.head.account_type === "CASH_TILL";
  const monthEnd = lastDayOf(previousMonth(currentMonth()));
  const balance_changes = unit.rows.map((a) => ({ currency: a.currency, change: pct(a.current_balance, balanceAt(env.rows, a, monthEnd)) }));
  let month: AccountDetail["month"] = null;
  let unreconciled: number | null = null;
  let monthLines: number | null = null;
  let last: AccountDetail["last_statement"] = null;
  let latestImport: string | null = null;
  if (!till) {
    const row = unit.head;
    const imports = env.rows.imports.filter((i) => i.financial_account_id === row.financial_account_id && i.import_status !== "FAILED").sort((a, b) => b.period_month.localeCompare(a.period_month) || (b.imported_at ?? "").localeCompare(a.imported_at ?? ""));
    const latest = imports[0];
    if (latest) {
      last = { period_month: latest.period_month, imported_at: latest.imported_at };
      latestImport = latest.statement_import_id;
      const flow = (period: string) => {
        const txs = env.rows.transactions.filter((t) => t.financial_account_id === row.financial_account_id && t.transaction_date >= period && t.transaction_date <= lastDayOf(period));
        return { in: sumAmounts(txs.filter((t) => t.amount > 0).map((t) => t.amount), row.currency), out: sumAmounts(txs.filter((t) => t.amount < 0).map((t) => -t.amount), row.currency) };
      };
      const now = flow(latest.period_month);
      const before = flow(previousMonth(latest.period_month));
      month = { period_month: latest.period_month, money_in: now.in, money_out: now.out, money_in_change: pct(now.in, before.in), money_out_change: pct(now.out, before.out) };
      const counted = env.rows.lines.filter((l) => l.statement_import_id === latest.statement_import_id && !l.is_duplicate);
      monthLines = counted.length;
      unreconciled = counted.filter((l) => !isResolved(l)).length;
    }
  }
  return ok({ account: toAccount(env, unit), balance_changes, month, unreconciled_lines: unreconciled, month_line_count: monthLines, last_statement: last, latest_import_id: latestImport });
}

export function getBalanceSeries(env: Env, id: string, q: { range?: "31d" | "90d" | "12m" } = {}): Result<{ date: string; balance: number }[] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit || unit.head.account_type === "CASH_TILL") return notFound(env);
  const range = q.range ?? "31d";
  const row = unit.head;
  const today = todayIso();
  const dates: string[] = [];
  if (range === "12m") {
    let month = currentMonth();
    for (let i = 0; i < 12; i++) {
      dates.unshift(i === 0 ? today : lastDayOf(month));
      month = previousMonth(month);
    }
    // the current month's end-of-day is today; earlier months end on their last day
    dates[11] = today;
  } else {
    const days = range === "31d" ? 31 : 90;
    for (let i = days - 1; i >= 0; i--) dates.push(addDays(today, -i));
  }
  return ok(dates.map((date) => ({ date, balance: balanceAt(env.rows, row, date) })));
}

export type ReconSummary = { reconciliation_id: string; statement_import_id: string | null; period_month: string; status: string; matched: number; total: number; updated_at: string };

export function getAccountReconciliations(env: Env, id: string, q: { limit?: number; has_import?: boolean } = {}): Result<ReconSummary[] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit || unit.head.account_type === "CASH_TILL") return notFound(env);
  const out: ReconSummary[] = [];
  for (const rec of env.rows.reconciliations.filter((r) => r.financial_account_id === unit.head.financial_account_id).sort((a, b) => (a.period_month < b.period_month ? 1 : -1))) {
    const imp = env.rows.imports.find((i) => i.reconciliation_id === rec.reconciliation_id);
    if (q.has_import && !imp) continue;
    const counted = imp ? env.rows.lines.filter((l) => l.statement_import_id === imp.statement_import_id && !l.is_duplicate) : [];
    out.push({ reconciliation_id: rec.reconciliation_id, statement_import_id: imp?.statement_import_id ?? null, period_month: rec.period_month, status: rec.status, matched: counted.filter(isResolved).length, total: counted.length, updated_at: rec.signed_off_at ?? rec.returned_at ?? rec.submitted_at ?? imp?.imported_at ?? NOW });
  }
  return ok(q.limit ? out.slice(0, q.limit) : out);
}

export type TransactionDto = {
  transaction_id: string;
  financial_account_id: string;
  transaction_date: string;
  description: string;
  reference_number: string | null;
  amount: number;
  currency: Currency;
  exchange_rate: number;
  usd_equivalent: number;
  transaction_category_id: string | null;
  category_name: string | null;
  statement_line_id: string | null;
  reconciliation_status: "MATCHED" | "NEEDS_REVIEW" | "UNMATCHED";
  running_balance: number;
  is_locked: boolean;
};

export type TransactionQuery = {
  search?: string;
  date_from?: string | null;
  date_to?: string | null;
  direction?: "IN" | "OUT" | null;
  transaction_category_id?: string | null;
  uncategorised?: boolean;
  reconciliation_status?: string | null;
  page?: string | null;
  size?: string | null;
};

export type TotalsByCurrency = { currency: Currency; opening_balance: number; total_credits: number; total_debits: number; closing_balance: number };

export type TransactionList = {
  rows: TransactionDto[];
  total: number;
  page: number;
  page_size: number;
  totals_by_currency: TotalsByCurrency[];
  opening_balance: number | null;
  total_credits: number | null;
  total_debits: number | null;
  closing_balance: number | null;
  /** The default Date filter: the latest statement month, or the current month for a till */
  default_month: string;
};

const txOrder = (a: { transaction_date: string; transaction_id: string }, b: { transaction_date: string; transaction_id: string }) =>
  a.transaction_date < b.transaction_date ? -1 : a.transaction_date > b.transaction_date ? 1 : Number(a.transaction_id.split("-").pop()) - Number(b.transaction_id.split("-").pop());

function transactionsOf(env: Env, unit: AccountUnit, q: TransactionQuery) {
  const till = unit.head.account_type === "CASH_TILL";
  const ids = accountIdsOf(unit);
  const latestImport = till ? null : env.rows.imports.filter((i) => i.financial_account_id === unit.head.financial_account_id && i.import_status !== "FAILED").sort((a, b) => (a.period_month < b.period_month ? 1 : -1))[0];
  const default_month = till ? currentMonth() : (latestImport?.period_month ?? currentMonth());
  const from = q.date_from === undefined ? default_month : q.date_from;
  const to = q.date_to === undefined ? (q.date_from === undefined || from === null ? (from === null ? null : lastDayOf(default_month)) : lastDayOf(from)) : q.date_to;
  // running balances over the whole history, per account row, in date order
  const running = new Map<string, number>();
  for (const row of unit.rows) {
    let balance = Math.round(row.opening_balance * (row.currency === "KHR" ? 1 : 100));
    for (const t of env.rows.transactions.filter((t) => t.financial_account_id === row.financial_account_id).sort(txOrder)) {
      balance += Math.round(t.amount * (row.currency === "KHR" ? 1 : 100));
      running.set(t.transaction_id, balance / (row.currency === "KHR" ? 1 : 100));
    }
  }
  const lockedMonths = new Set(env.rows.reconciliations.filter((r) => ids.includes(r.financial_account_id) && isLockedStatus(r.status)).map((r) => `${r.financial_account_id}|${r.period_month}`));
  const all: TransactionDto[] = env.rows.transactions
    .filter((t) => ids.includes(t.financial_account_id))
    .sort(txOrder)
    .reverse()
    .map((t) => ({
      transaction_id: t.transaction_id,
      financial_account_id: t.financial_account_id,
      transaction_date: t.transaction_date,
      description: t.description,
      reference_number: t.reference_number,
      amount: t.amount,
      currency: t.currency,
      exchange_rate: t.exchange_rate,
      usd_equivalent: t.usd_equivalent,
      transaction_category_id: t.transaction_category_id,
      category_name: env.rows.categories.find((c) => c.transaction_category_id === t.transaction_category_id)?.category_name ?? null,
      statement_line_id: t.statement_line_id,
      reconciliation_status: t.reconciliation_status,
      running_balance: running.get(t.transaction_id) ?? 0,
      is_locked: !till && lockedMonths.has(`${t.financial_account_id}|${monthStart(t.transaction_date)}`),
    }));
  const inRange = all.filter((t) => (from === null || t.transaction_date >= from) && (to === null || t.transaction_date <= to));
  const text = normalise(q.search ?? "");
  const filtered = inRange.filter(
    (t) =>
      (!text || t.description.toLowerCase().includes(text) || (t.reference_number ?? "").toLowerCase().includes(text)) &&
      (!q.direction || (q.direction === "IN" ? t.amount > 0 : t.amount < 0)) &&
      (!q.transaction_category_id || t.transaction_category_id === q.transaction_category_id) &&
      (!q.uncategorised || t.transaction_category_id === null) &&
      (till || !q.reconciliation_status || t.reconciliation_status === q.reconciliation_status),
  );
  const totals: TotalsByCurrency[] = unit.rows.map((row) => {
    const inCurrency = inRange.filter((t) => t.financial_account_id === row.financial_account_id);
    const opening = from === null ? row.opening_balance : sumAmounts([row.opening_balance, ...all.filter((t) => t.financial_account_id === row.financial_account_id && t.transaction_date < from).map((t) => t.amount)], row.currency);
    const credits = sumAmounts(inCurrency.filter((t) => t.amount > 0).map((t) => t.amount), row.currency);
    const debits = sumAmounts(inCurrency.filter((t) => t.amount < 0).map((t) => -t.amount), row.currency);
    return { currency: row.currency, opening_balance: opening, total_credits: credits, total_debits: debits, closing_balance: sumAmounts([opening, credits, -debits], row.currency) };
  });
  return { filtered, totals, default_month, till };
}

export function getTransactions(env: Env, id: string, q: TransactionQuery = {}): Result<TransactionList | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  const { filtered, totals, default_month, till } = transactionsOf(env, unit, q);
  const size = q.size && [10, 25, 50].includes(Number(q.size)) ? q.size : q.size && /^[1-9]\d*$/.test(q.size) ? q.size : "10";
  const page = paginate(filtered, q.page ?? null, size);
  const single = till ? null : totals[0];
  return ok({
    rows: page.rows,
    total: page.total,
    page: page.page,
    page_size: page.page_size,
    totals_by_currency: totals,
    opening_balance: single?.opening_balance ?? null,
    total_credits: single?.total_credits ?? null,
    total_debits: single?.total_debits ?? null,
    closing_balance: single?.closing_balance ?? null,
    default_month,
  });
}

export type ExportData = { format: "csv" | "xlsx"; file_name: string; columns: string[]; rows: (string | number)[][] };

export function getTransactionsExport(env: Env, id: string, q: TransactionQuery & { format: "csv" | "xlsx" }): Result<ExportData | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  const { filtered, till } = transactionsOf(env, unit, q);
  const columns = ["transaction_date", "description", "reference_number", "category_name", "amount", "currency", "exchange_rate", "usd_equivalent", ...(till ? [] : ["reconciliation_status"])];
  const rows = filtered.map((t) => [t.transaction_date, t.description, t.reference_number ?? "", t.category_name ?? common.uncategorised, t.amount, t.currency, t.exchange_rate, t.usd_equivalent, ...(till ? [] : [t.reconciliation_status])]);
  return ok({ format: q.format, file_name: fill(q.format === "csv" ? exportFile.csvName : exportFile.xlsxName, { account: slug(unit.head.account_name) }), columns, rows });
}

export function patchTransaction(env: Env, id: string, body: { transaction_category_id: string | null }): Result<TransactionDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  const tx = env.rows.transactions.find((t) => t.transaction_id === id);
  const account = tx ? env.rows.accounts.find((a) => a.financial_account_id === tx.financial_account_id) : undefined;
  if (!tx || !account || !inScope(env, account)) return notFound(env);
  if (!body.transaction_category_id || !env.rows.categories.some((c) => c.transaction_category_id === body.transaction_category_id)) return invalid({ transaction_category_id: "M70" });
  const locked = account.account_type !== "CASH_TILL" && env.rows.reconciliations.some((r) => r.financial_account_id === account.financial_account_id && r.period_month === monthStart(tx.transaction_date) && isLockedStatus(r.status));
  if (locked) return invalidState();
  const categoryId = body.transaction_category_id;
  const rows = recategorise(env.rows, id, categoryId, { user_id: env.caller.user_id });
  const next = { ...env, rows };
  const dto = transactionsOf(next, unitById(next, account.till_group_id ?? account.financial_account_id)!, { date_from: null, date_to: null }).filtered.find((t) => t.transaction_id === id)!;
  return withRemote(ok(dto, rows), async () => {
    const answer = await categorizeTransactionsAction([id], categoryId);
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export type CategorySummary = { total: number; rows: { transaction_category_id: string; category_name: string; count: number; total: number; share: number }[] };

export function getCategorySummary(env: Env, id: string, q: { period_month: string; direction?: "IN" | "OUT" }): Result<CategorySummary | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  const direction = q.direction ?? "OUT";
  const txs = env.rows.transactions.filter((t) => t.financial_account_id === unit.head.financial_account_id && t.transaction_date >= q.period_month && t.transaction_date <= lastDayOf(q.period_month) && (direction === "IN" ? t.amount > 0 : t.amount < 0) && t.transaction_category_id !== null);
  const total = sumAmounts(txs.map((t) => Math.abs(t.amount)), unit.head.currency);
  const byCategory = new Map<string, number[]>();
  for (const t of txs) byCategory.set(t.transaction_category_id!, [...(byCategory.get(t.transaction_category_id!) ?? []), Math.abs(t.amount)]);
  const rows = [...byCategory.entries()]
    .map(([transaction_category_id, amounts]) => ({ transaction_category_id, category_name: env.rows.categories.find((c) => c.transaction_category_id === transaction_category_id)?.category_name ?? "", count: amounts.length, total: sumAmounts(amounts, unit.head.currency), share: total === 0 ? 0 : roundHalfUp((sumAmounts(amounts, unit.head.currency) / total) * 100, 1) }))
    .sort((a, b) => b.total - a.total);
  return ok({ total, rows });
}

export type LinkableRecord = { matched_record_type: "TRANSACTION" | "INVOICE" | "BILL"; matched_record_id: string; label: string; amount: number; date: string };

export function getLinkableRecords(env: Env, id: string, q: { amount?: number; date?: string; statement_line_id?: string } = {}): Result<LinkableRecord[] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const unit = unitById(env, id);
  if (!unit) return notFound(env);
  // A line out of scope is a 404 too
  const line = q.statement_line_id ? env.rows.lines.find((l) => l.statement_line_id === q.statement_line_id) : undefined;
  if (q.statement_line_id) {
    const lineImport = line ? env.rows.imports.find((i) => i.statement_import_id === line.statement_import_id) : undefined;
    const lineAccount = lineImport ? env.rows.accounts.find((a) => a.financial_account_id === lineImport.financial_account_id) : undefined;
    if (!line || !lineAccount || !inScope(env, lineAccount)) return notFound(env);
  }
  const importIds = new Set(env.rows.imports.filter((i) => accountIdsOf(unit).includes(i.financial_account_id)).map((i) => i.statement_import_id));
  const taken = new Set(env.rows.lines.filter((l) => importIds.has(l.statement_import_id)).map((l) => l.matched_record_id).filter(Boolean));
  const records: LinkableRecord[] = env.rows.transactions
    .filter((t) => t.financial_account_id === unit.head.financial_account_id && t.statement_line_id === null && !taken.has(t.transaction_id))
    .map((t) => ({ matched_record_type: "TRANSACTION" as const, matched_record_id: t.transaction_id, label: t.description, amount: t.amount, date: t.transaction_date }));
  const sorted = records.sort((a, b) => Number(b.amount === q.amount) - Number(a.amount === q.amount) || (a.date < b.date ? 1 : -1));
  const unlinked = line?.unlinked_record_id ? env.rows.transactions.find((t) => t.transaction_id === line.unlinked_record_id && accountIdsOf(unit).includes(t.financial_account_id)) : undefined;
  if (!unlinked || taken.has(unlinked.transaction_id)) return ok(sorted);
  const first: LinkableRecord = { matched_record_type: "TRANSACTION", matched_record_id: unlinked.transaction_id, label: unlinked.description, amount: unlinked.amount, date: unlinked.transaction_date };
  return ok([first, ...sorted.filter((r) => r.matched_record_id !== unlinked.transaction_id)]);
}

export type RuleDto = { rule_id: string; financial_account_id: string; match_text: string; transaction_category_id: string; category_name: string; is_active: boolean; is_learned: boolean; created_at: string };

const ruleDto = (rows: BankingRows, rule: BankingRows["rules"][number]): RuleDto => ({
  rule_id: rule.rule_id,
  financial_account_id: rule.financial_account_id,
  match_text: rule.match_text,
  transaction_category_id: rule.transaction_category_id,
  category_name: rows.categories.find((c) => c.transaction_category_id === rule.transaction_category_id)?.category_name ?? "",
  is_active: rule.is_active,
  is_learned: rule.is_learned,
  created_at: rule.created_at,
});

export function getRules(env: Env, q: { financial_account_id: string }): Result<RuleDto[] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const unit = unitById(env, q.financial_account_id);
  if (!unit) return notFound(env);
  const list = env.rows.rules
    .filter((r) => r.financial_account_id === unit.head.financial_account_id || r.financial_account_id === "*")
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  return ok(list.map((r) => ruleDto(env.rows, { ...r, financial_account_id: unit.head.financial_account_id })));
}

export function postRule(env: Env, body: { financial_account_id: string; match_text: string; transaction_category_id: string | null; is_learned?: boolean; /** The line a rule was saved from in Review and fix */ statement_line_id?: string }): Result<RuleDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const unit = unitById(env, body.financial_account_id);
  if (!unit) return notFound(env);
  const text = body.match_text.trim();
  if (characterCount(text) > MAX_RULE_TEXT) return tooLong("match_text");
  const errors: Record<string, "M68" | "M70"> = {};
  if (text === "") errors.match_text = "M68";
  if (!body.transaction_category_id) errors.transaction_category_id = "M70";
  if (Object.keys(errors).length > 0) return invalid(errors);
  const accountId = unit.head.financial_account_id;
  if (env.rows.rules.some((r) => (r.financial_account_id === accountId || r.financial_account_id === "*") && normalise(r.match_text) === normalise(text))) return fail(409, "RULE_EXISTS", fill(m.M58, { text }));
  const categoryId = body.transaction_category_id!;
  return withRemote(ok<RuleDto | null>(null, undefined, m.M46Rule, 201, "CREATED"), async () => {
    const answer = await createCategoryRuleAction({
      match_type: "CONTAINS",
      match_text: text,
      business_category_id: categoryId,
      apply_to_existing: true,
    });
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export function patchRule(env: Env, id: string, body: { is_active: boolean }): Result<RuleDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const rule = env.rows.rules.find((r) => r.rule_id === id);
  const account = rule
    ? rule.financial_account_id === "*"
      ? env.rows.accounts[0]
      : env.rows.accounts.find((a) => a.financial_account_id === rule.financial_account_id)
    : undefined;
  if (!rule || (account && !inScope(env, account))) return notFound(env);
  const rows = toggleRule(env.rows, id, body.is_active);
  return withRemote(ok(ruleDto(rows, rows.rules.find((r) => r.rule_id === id)!), rows), async () => {
    const answer = await toggleCategoryRuleAction(id, body.is_active);
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export function getTransactionCategories(env: Env): Result<BankingRows["categories"] | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  return ok(env.rows.categories);
}
