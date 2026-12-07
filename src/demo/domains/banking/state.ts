import "server-only";

import { sampleDocumentUrl } from "../../core/files";
import type { Ctx } from "../../core/router";
import { type DemoDb, domainState } from "../../core/store";
import { dateAgo, daysAgo, monthBounds, monthKey, rng, round2, stableId } from "../../core/util";
import { BRANCH, type DemoFinancialCategory, EXCHANGE_RATE, FIN_CATEGORY, USER } from "../../seed/core";

/** Financial accounts, their transactions, imported bank statements, reconciliations and category rules (finance-service). */

export type Currency = "USD" | "KHR";
export type AccountType = "CASH_TILL" | "BANK_ACCOUNT" | "MOBILE_WALLET";
export type TxType = "INCOME" | "EXPENSE";
export type TxStatus = "DRAFT" | "POSTED" | "REVERSED";
export type TxSource = "MANUAL_ENTRY" | "BANK_IMPORT" | "AI_RECEIPT" | "FILE_IMPORT" | "SALE" | "PAYMENT" | "WEBHOOK";
export type CategorySource = "MANUAL" | "AI_SUGGESTED" | "RULE_BASED";
export type ReconStatus = "IN_PROGRESS" | "SUBMITTED" | "RETURNED" | "SIGNED_OFF";
export type MatchType = "CONTAINS" | "STARTS_WITH" | "EQUALS";

export type BankAccount = {
  financial_account_id: string;
  account_name: string;
  account_type: AccountType;
  currency: Currency;
  starting_balance: number;
  is_business_wide: boolean;
  is_active: boolean;
  branch_id: string | null;
  created_at: string;
};

export type BankTransaction = {
  transaction_id: string;
  transaction_type: TxType;
  /** Always positive, in `original_currency` (the account's currency) */
  original_amount: number;
  original_currency: Currency;
  exchange_rate: number;
  usd_equivalent: number;
  transaction_date: string;
  description: string;
  counterparty_name: string | null;
  reference_number: string | null;
  status: TxStatus;
  source: TxSource;
  category_source: CategorySource | null;
  attachment_url: string | null;
  reversal_reason: string | null;
  reversed_at: string | null;
  transfer_group_id: string | null;
  financial_account_id: string;
  branch_id: string | null;
  business_category_id: string;
  created_by_user_id: string | null;
  reversed_by_user_id: string | null;
  created_at: string;
  /** The statement line this record was created from, if any */
  created_from_line_id: string | null;
};

export type StatementImport = {
  import_job_id: string;
  financial_account_id: string;
  period_start: string;
  period_end: string;
  received_at: string;
  file: { file_name: string; url: string } | null;
  created_by_user_id: string | null;
};

export type StatementLine = {
  bank_transaction_id: string;
  import_job_id: string;
  financial_account_id: string;
  transaction_date: string;
  description: string;
  /** Signed, in the account's currency: positive = money in */
  amount: number;
  reference_number: string | null;
  balance: number | null;
  currency: Currency;
  reconciliation_status: "MATCHED" | "UNMATCHED" | "DISCREPANCY";
  suggestion_status: "PENDING" | "ACCEPTED" | "REJECTED" | null;
  suggested_transaction_id: string | null;
  matched_transaction_id: string | null;
  is_exception: boolean;
  exception_note: string | null;
  is_duplicate: boolean;
  is_excluded: boolean;
  business_category_id: string | null;
};

export type Reconciliation = {
  reconciliation_id: string;
  financial_account_id: string;
  import_job_id: string | null;
  period_start: string;
  period_end: string;
  statement_opening_balance: number;
  statement_closing_balance: number;
  status: ReconStatus;
  review_note: string | null;
  reopen_reason: string | null;
  prepared_by_user_id: string | null;
  signed_off_by_user_id: string | null;
  submitted_at: string | null;
  signed_off_at: string | null;
  created_at: string;
};

export type CategoryRule = {
  business_category_rule_id: string;
  match_type: MatchType;
  match_text: string;
  business_category_id: string;
  is_active: boolean;
  created_by_user_id: string | null;
  created_at: string;
  applied_count: number;
};

export type CategoryRequestRecord = {
  category_request_id: string;
  category_name: string;
  category_type: string;
  reason: string | null;
  requested_by: string;
  created_at: string;
};

export type BankingState = {
  accounts: BankAccount[];
  transactions: BankTransaction[];
  imports: StatementImport[];
  lines: StatementLine[];
  reconciliations: Reconciliation[];
  rules: CategoryRule[];
  /** Fields of a financial category that `db.core.financialCategories` has no room for */
  categoryMeta: Record<string, { description: string | null; updated_at: string }>;
  categoryRequests: CategoryRequestRecord[];
};

export const ACCOUNT = {
  operating: stableId("fin-account:operating-usd"),
  riel: stableId("fin-account:operating-khr"),
  kampotBank: stableId("fin-account:kampot-usd"),
  wallet: stableId("fin-account:khqr-wallet-siem-reap"),
  tillPpUsd: stableId("fin-account:till-pp-usd"),
  tillPpKhr: stableId("fin-account:till-pp-khr"),
  tillSrUsd: stableId("fin-account:till-sr-usd"),
  tillSrKhr: stableId("fin-account:till-sr-khr"),
  tillKpUsd: stableId("fin-account:till-kp-usd"),
  tillKpKhr: stableId("fin-account:till-kp-khr"),
  oldSavings: stableId("fin-account:old-savings"),
} as const;

// ---- Money helpers ----

export const roundFor = (currency: Currency, n: number) => (currency === "KHR" ? Math.round(n) : round2(n));
export const toUsd = (amount: number, currency: Currency, rate = EXCHANGE_RATE) => (currency === "KHR" ? round2(amount / rate) : round2(amount));
/** A USD figure in the account's currency (KHR rounded to 100 riel, as people pay) */
export const fromUsd = (usd: number, currency: Currency) => (currency === "KHR" ? Math.round((usd * EXCHANGE_RATE) / 100) * 100 : round2(usd));

/** What a transaction does to its account's balance, in the account's currency */
export function effectOf(tx: BankTransaction, account: BankAccount): number {
  let amount = tx.original_amount;
  if (tx.original_currency !== account.currency) {
    amount = account.currency === "KHR" ? tx.original_amount * tx.exchange_rate : tx.original_amount / tx.exchange_rate;
  }
  return tx.transaction_type === "EXPENSE" ? -amount : amount;
}

/** The book balance of an account: its opening balance and every posted transaction (up to `through`, inclusive) */
export function bookBalance(state: BankingState, account: BankAccount, through?: string): number {
  let sum = account.starting_balance;
  for (const tx of state.transactions) {
    if (tx.financial_account_id !== account.financial_account_id || tx.status !== "POSTED") continue;
    if (through && tx.transaction_date > through) continue;
    sum += effectOf(tx, account);
  }
  return roundFor(account.currency, sum);
}

// ---- Categories (kept in db.core.financialCategories) ----

export type CategoryKind = "INCOME" | "EXPENSE" | "TRANSFER" | "UNCATEGORIZED";

export const categoryKind = (c: DemoFinancialCategory): CategoryKind =>
  c.category_type === "SYSTEM" ? (c.category_id === FIN_CATEGORY.transfer ? "TRANSFER" : "UNCATEGORIZED") : c.category_type;

export const findCategory = (db: DemoDb, id: string | null | undefined) =>
  id ? db.core.financialCategories.find((c) => c.category_id === id) : undefined;

// ---- Scope ----

/** The branch a branch manager is locked to; for the owner, the branch asked for (null = all) */
export const scopeOf = (ctx: Ctx, requested?: string | null) => ctx.branchScope(requested ?? null);

export const accountInScope = (ctx: Ctx, account: BankAccount, requested?: string | null) => {
  const scope = scopeOf(ctx, requested);
  return !scope || account.branch_id === scope;
};

// ---- Seed ----

const pad = (n: number) => String(n).padStart(2, "0");

function dayOf(month: string, day: number): string {
  const { to } = monthBounds(month);
  const last = Number(to.slice(8, 10));
  return `${month}-${pad(Math.min(day, last))}`;
}

type TxSeed = {
  key: string;
  account: string;
  date: string;
  type: TxType;
  usd: number;
  description: string;
  category: string;
  branch: string;
  source?: TxSource;
  categorySource?: CategorySource | null;
  counterparty?: string | null;
  status?: TxStatus;
  reversal?: string;
  /** Both legs of a transfer between own accounts share it */
  group?: string;
};

function seedAccounts(): BankAccount[] {
  const acc = (id: string, name: string, type: AccountType, currency: Currency, branch: string | null, age: number, active = true): BankAccount => ({
    financial_account_id: id,
    account_name: name,
    account_type: type,
    currency,
    starting_balance: 0,
    is_business_wide: branch === null,
    is_active: active,
    branch_id: branch,
    created_at: daysAgo(age, 9),
  });
  return [
    acc(ACCOUNT.operating, "Mekong Trade Bank · Operating", "BANK_ACCOUNT", "USD", null, 215),
    acc(ACCOUNT.riel, "Mekong Trade Bank · Riel", "BANK_ACCOUNT", "KHR", null, 215),
    acc(ACCOUNT.kampotBank, "Coastal Rural Bank · Kampot", "BANK_ACCOUNT", "USD", BRANCH.kampot, 205),
    acc(ACCOUNT.wallet, "KHQR Wallet · Siem Reap", "MOBILE_WALLET", "USD", BRANCH.siemReap, 200),
    acc(ACCOUNT.tillPpUsd, "BKK1 till", "CASH_TILL", "USD", BRANCH.phnomPenh, 215),
    acc(ACCOUNT.tillPpKhr, "BKK1 till", "CASH_TILL", "KHR", BRANCH.phnomPenh, 215),
    acc(ACCOUNT.tillSrUsd, "Siem Reap till", "CASH_TILL", "USD", BRANCH.siemReap, 210),
    acc(ACCOUNT.tillSrKhr, "Siem Reap till", "CASH_TILL", "KHR", BRANCH.siemReap, 210),
    acc(ACCOUNT.tillKpUsd, "Kampot till", "CASH_TILL", "USD", BRANCH.kampot, 205),
    acc(ACCOUNT.tillKpKhr, "Kampot till", "CASH_TILL", "KHR", BRANCH.kampot, 205),
    acc(ACCOUNT.oldSavings, "Lotus Savings (closed)", "BANK_ACCOUNT", "USD", null, 400, false),
  ];
}

const SUPPLIERS = ["Angkor Beverage Distributors", "Mekong Dry Goods Wholesale", "Golden Grain Trading", "Tonle Household Supply"];
const LANDLORDS: Record<string, string> = {
  [BRANCH.phnomPenh]: "Boeng Keng Holdings",
  [BRANCH.siemReap]: "Sivatha Property Co.",
  [BRANCH.kampot]: "Riverside Estates Kampot",
};
const SHORT: Record<string, string> = { [BRANCH.phnomPenh]: "BKK1", [BRANCH.siemReap]: "Siem Reap", [BRANCH.kampot]: "Kampot" };

/** Income and spending of each branch, about in line with `db.core.monthly`, spread over its accounts. */
function txPlan(db: DemoDb): TxSeed[] {
  const r = rng("banking:transactions");
  const today = dateAgo(0);
  const out: TxSeed[] = [];
  const add = (seed: TxSeed) => {
    if (seed.date <= today && seed.usd > 0) out.push(seed);
  };
  for (let offset = 5; offset >= 0; offset--) {
    const month = monthKey(offset);
    for (const branch of [BRANCH.phnomPenh, BRANCH.siemReap, BRANCH.kampot]) {
      const fig = db.core.monthly.find((m) => m.month === month && m.branch_id === branch);
      if (!fig) continue;
      // The current month's figure is already partial; grossing it back up keeps each payment its usual size
      const scale = offset === 0 ? Math.max(1, new Date().getUTCDate()) / 30 : 1;
      const income = fig.income / scale;
      const expense = fig.expense / scale;
      const k = `${month}:${SHORT[branch]}`;
      const n = () => r.float(0.92, 1.08);
      const name = SHORT[branch];
      const kampot = branch === BRANCH.kampot;
      const tillUsd = branch === BRANCH.phnomPenh ? ACCOUNT.tillPpUsd : branch === BRANCH.siemReap ? ACCOUNT.tillSrUsd : ACCOUNT.tillKpUsd;
      const tillKhr = branch === BRANCH.phnomPenh ? ACCOUNT.tillPpKhr : branch === BRANCH.siemReap ? ACCOUNT.tillSrKhr : ACCOUNT.tillKpKhr;
      const bank = kampot ? ACCOUNT.kampotBank : ACCOUNT.operating;

      // Money in
      if (branch === BRANCH.phnomPenh) {
        [7, 14, 21, 28].forEach((day, i) =>
          add({ key: `${k}:dep${i}`, account: bank, date: dayOf(month, day), type: "INCOME", usd: income * 0.21 * n(), description: `Card terminal settlement – ${name} week ${i + 1}`, category: FIN_CATEGORY.sales, branch, source: "WEBHOOK" }),
        );
        add({ key: `${k}:till`, account: tillUsd, date: dayOf(month, 3), type: "INCOME", usd: income * 0.1 * n(), description: "Till takings", category: FIN_CATEGORY.sales, branch, source: "SALE" });
        add({ key: `${k}:tillkhr`, account: tillKhr, date: dayOf(month, 25), type: "INCOME", usd: income * 0.06 * n(), description: "Till takings (riel)", category: FIN_CATEGORY.sales, branch, source: "SALE" });
      } else if (branch === BRANCH.siemReap) {
        [10, 24].forEach((day, i) =>
          add({ key: `${k}:khqr${i}`, account: ACCOUNT.wallet, date: dayOf(month, day), type: "INCOME", usd: income * 0.27 * n(), description: `KHQR settlement – ${name}`, category: FIN_CATEGORY.sales, branch, source: "WEBHOOK", categorySource: "RULE_BASED" }),
        );
        [3, 16].forEach((day, i) =>
          add({ key: `${k}:till${i}`, account: tillUsd, date: dayOf(month, day), type: "INCOME", usd: income * 0.19 * n(), description: "Till takings", category: FIN_CATEGORY.sales, branch, source: "SALE" }),
        );
        add({ key: `${k}:tillkhr`, account: tillKhr, date: dayOf(month, 20), type: "INCOME", usd: income * 0.06 * n(), description: "Till takings (riel)", category: FIN_CATEGORY.sales, branch, source: "SALE" });
      } else {
        [8, 22].forEach((day, i) =>
          add({ key: `${k}:dep${i}`, account: bank, date: dayOf(month, day), type: "INCOME", usd: income * 0.3 * n(), description: `Card terminal settlement – ${name}`, category: FIN_CATEGORY.sales, branch, source: "WEBHOOK" }),
        );
        add({ key: `${k}:till`, account: tillUsd, date: dayOf(month, 3), type: "INCOME", usd: income * 0.24 * n(), description: "Till takings", category: FIN_CATEGORY.sales, branch, source: "SALE" });
        add({ key: `${k}:tillkhr`, account: tillKhr, date: dayOf(month, 19), type: "INCOME", usd: income * 0.05 * n(), description: "Till takings (riel)", category: FIN_CATEGORY.sales, branch, source: "SALE" });
      }
      if (r.chance(0.4)) {
        add({ key: `${k}:delivery`, account: bank, date: dayOf(month, 17), type: "INCOME", usd: r.float(35, 120), description: "Delivery fees – catering orders", category: FIN_CATEGORY.delivery, branch, counterparty: "Sokha Catering" });
      }

      // Money out
      add({ key: `${k}:rent`, account: bank, date: dayOf(month, 1), type: "EXPENSE", usd: round2(expense * 0.13), description: `Shop rent – ${name}`, category: FIN_CATEGORY.rent, branch, counterparty: LANDLORDS[branch] });
      add({ key: `${k}:salaries`, account: bank, date: dayOf(month, 28), type: "EXPENSE", usd: expense * 0.26 * n(), description: `Staff salaries – ${name}`, category: FIN_CATEGORY.salaries, branch });
      const supplier = SUPPLIERS[(offset + (kampot ? 2 : branch === BRANCH.siemReap ? 1 : 0)) % SUPPLIERS.length];
      add({ key: `${k}:stock1`, account: bank, date: dayOf(month, 8), type: "EXPENSE", usd: expense * 0.26 * n(), description: `Stock purchase – ${supplier}`, category: FIN_CATEGORY.inventory, branch, counterparty: supplier, categorySource: r.chance(0.4) ? "AI_SUGGESTED" : "MANUAL" });
      add({ key: `${k}:stock2`, account: bank, date: dayOf(month, 18), type: "EXPENSE", usd: expense * 0.2 * n(), description: "Stock purchase – Angkor Beverage Distributors", category: FIN_CATEGORY.inventory, branch, counterparty: "Angkor Beverage Distributors", categorySource: "RULE_BASED" });
      add({ key: `${k}:power`, account: kampot ? tillKhr : ACCOUNT.riel, date: dayOf(month, 12), type: "EXPENSE", usd: expense * 0.05 * n(), description: `City Power & Water – ${name}`, category: FIN_CATEGORY.utilities, branch, counterparty: "City Power & Water", categorySource: "RULE_BASED" });
      add({ key: `${k}:transport`, account: tillUsd, date: dayOf(month, 9), type: "EXPENSE", usd: expense * 0.025 * n(), description: "Tuk-tuk delivery fuel", category: FIN_CATEGORY.transport, branch });
      add({ key: `${k}:supplies`, account: tillUsd, date: dayOf(month, 16), type: "EXPENSE", usd: expense * 0.018 * n(), description: "Shopping bags & cleaning supplies", category: FIN_CATEGORY.supplies, branch });
      if (r.chance(0.35)) {
        add({ key: `${k}:repair`, account: tillUsd, date: dayOf(month, 23), type: "EXPENSE", usd: r.float(40, 160), description: r.pick(["Freezer repair", "Air-con service", "Shelf repair"]), category: FIN_CATEGORY.maintenance, branch });
      }
      if (branch === BRANCH.phnomPenh) {
        add({ key: `${k}:marketing`, account: bank, date: dayOf(month, 20), type: "EXPENSE", usd: expense * 0.02 * n(), description: "Social media promotion", category: FIN_CATEGORY.marketing, branch, counterparty: "Lotus Digital Agency" });
      }
      if (branch !== BRANCH.siemReap) {
        add({ key: `${k}:fee`, account: bank, date: dayOf(month, 31), type: "EXPENSE", usd: kampot ? 1.5 : 3, description: "Monthly account fee", category: FIN_CATEGORY.bankFees, branch, source: "BANK_IMPORT", categorySource: "RULE_BASED" });
      }
    }
  }

  // A few records nobody has categorised yet, two reversed mistakes and some drafts waiting to be posted
  const m1 = monthKey(1);
  const m0 = monthKey(0);
  add({ key: "uncat:1", account: ACCOUNT.operating, date: dayOf(m1, 11), type: "INCOME", usd: 86, description: "Incoming transfer 012 778 220", category: FIN_CATEGORY.uncategorised, branch: BRANCH.phnomPenh, categorySource: null });
  add({ key: "uncat:2", account: ACCOUNT.tillSrUsd, date: dayOf(m1, 19), type: "EXPENSE", usd: 24.5, description: "Petty cash – misc", category: FIN_CATEGORY.uncategorised, branch: BRANCH.siemReap, categorySource: null });
  add({ key: "uncat:3", account: ACCOUNT.tillKpUsd, date: dayOf(m1, 21), type: "EXPENSE", usd: 18, description: "Market purchase – no receipt", category: FIN_CATEGORY.uncategorised, branch: BRANCH.kampot, categorySource: null });
  add({ key: "uncat:4", account: ACCOUNT.wallet, date: dateAgo(3), type: "INCOME", usd: 42, description: "KHQR transfer from customer", category: FIN_CATEGORY.uncategorised, branch: BRANCH.siemReap, source: "WEBHOOK", categorySource: null });
  add({ key: "uncat:5", account: ACCOUNT.tillPpUsd, date: dateAgo(2), type: "EXPENSE", usd: 12.75, description: "Ice delivery", category: FIN_CATEGORY.uncategorised, branch: BRANCH.phnomPenh, categorySource: null });
  add({ key: "other:1", account: ACCOUNT.operating, date: dayOf(monthKey(2), 26), type: "INCOME", usd: 150, description: "Supplier rebate – Golden Grain Trading", category: FIN_CATEGORY.otherIncome, branch: BRANCH.phnomPenh, counterparty: "Golden Grain Trading" });
  add({ key: "rev:1", account: ACCOUNT.tillPpUsd, date: dayOf(monthKey(2), 10), type: "EXPENSE", usd: 65, description: "Tuk-tuk delivery fuel", category: FIN_CATEGORY.transport, branch: BRANCH.phnomPenh, status: "REVERSED", reversal: "Entered twice" });
  add({ key: "rev:2", account: ACCOUNT.tillKpUsd, date: dayOf(m1, 7), type: "INCOME", usd: 210, description: "Till takings", category: FIN_CATEGORY.sales, branch: BRANCH.kampot, source: "SALE", status: "REVERSED", reversal: "Wrong amount – re-entered" });
  add({ key: "draft:1", account: ACCOUNT.tillPpUsd, date: dateAgo(1), type: "EXPENSE", usd: 32, description: "Water dispenser refill", category: FIN_CATEGORY.supplies, branch: BRANCH.phnomPenh, status: "DRAFT" });
  add({ key: "draft:2", account: ACCOUNT.tillKpUsd, date: dateAgo(0), type: "EXPENSE", usd: 15, description: "Tuk-tuk to market", category: FIN_CATEGORY.transport, branch: BRANCH.kampot, status: "DRAFT" });
  add({ key: "draft:3", account: ACCOUNT.tillSrKhr, date: dayOf(m0, 1), type: "EXPENSE", usd: 9.5, description: "Drinking water for staff", category: FIN_CATEGORY.supplies, branch: BRANCH.siemReap, status: "DRAFT" });

  // At month end most of the cash in the tills and the wallet is taken to the bank: a transfer, not income
  const banks: Record<string, [to: string, label: string]> = {
    [ACCOUNT.tillPpUsd]: [ACCOUNT.operating, "BKK1 till"],
    [ACCOUNT.tillSrUsd]: [ACCOUNT.operating, "Siem Reap till"],
    [ACCOUNT.wallet]: [ACCOUNT.operating, "KHQR wallet"],
    [ACCOUNT.tillKpUsd]: [ACCOUNT.kampotBank, "Kampot till"],
    [ACCOUNT.tillPpKhr]: [ACCOUNT.riel, "BKK1 till"],
    [ACCOUNT.tillSrKhr]: [ACCOUNT.riel, "Siem Reap till"],
  };
  for (let offset = 5; offset >= 0; offset--) {
    const month = monthKey(offset);
    for (const [from, [to, label]] of Object.entries(banks)) {
      const net = out
        .filter((s) => s.account === from && s.date.startsWith(month) && s.date <= dayOf(month, 26) && (s.status ?? "POSTED") === "POSTED")
        .reduce((sum, s) => sum + (s.type === "INCOME" ? s.usd : -s.usd), 0);
      const usd = Math.floor((net * 0.85) / 50) * 50;
      if (usd <= 0) continue;
      const group = `${month}:${from}`;
      const branch = out.find((s) => s.account === from)?.branch ?? BRANCH.phnomPenh;
      const toName = to === ACCOUNT.kampotBank ? "Coastal Rural Bank" : "Mekong Trade Bank";
      add({ key: `${group}:out`, account: from, date: dayOf(month, 27), type: "EXPENSE", usd, description: `Cash deposited to ${toName}`, category: FIN_CATEGORY.transfer, branch, group });
      add({ key: `${group}:in`, account: to, date: dayOf(month, 27), type: "INCOME", usd, description: `Cash deposit from ${label}`, category: FIN_CATEGORY.transfer, branch, group });
    }
  }
  return out;
}

function seedTransactions(db: DemoDb, accounts: BankAccount[]): BankTransaction[] {
  const byId = new Map(accounts.map((a) => [a.financial_account_id, a]));
  let ref = 40210;
  return txPlan(db)
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
    .map((s) => {
      const account = byId.get(s.account)!;
      const amount = fromUsd(s.usd, account.currency);
      const created = `${s.date}T0${s.type === "INCOME" ? 9 : 3}:30:00.000Z`;
      const bankLike = account.account_type !== "CASH_TILL";
      return {
        transaction_id: stableId(`fin-tx:${s.key}`),
        transaction_type: s.type,
        original_amount: amount,
        original_currency: account.currency,
        exchange_rate: EXCHANGE_RATE,
        usd_equivalent: toUsd(amount, account.currency),
        transaction_date: s.date,
        description: s.description,
        counterparty_name: s.counterparty ?? null,
        reference_number: bankLike ? `FT${ref++}` : null,
        status: s.status ?? "POSTED",
        source: s.source ?? "MANUAL_ENTRY",
        category_source: s.categorySource === undefined ? "MANUAL" : s.categorySource,
        attachment_url: null,
        reversal_reason: s.reversal ?? null,
        reversed_at: s.status === "REVERSED" ? created : null,
        transfer_group_id: s.group ? stableId(`transfer:${s.group}`) : null,
        financial_account_id: account.financial_account_id,
        branch_id: s.branch,
        business_category_id: s.category,
        created_by_user_id: s.branch === BRANCH.kampot ? USER.kampot : s.branch === BRANCH.siemReap ? USER.siemReap : USER.owner,
        reversed_by_user_id: s.status === "REVERSED" ? USER.owner : null,
        created_at: created,
        created_from_line_id: null,
      };
    });
}

/** Opening balances high enough that no account ever dips below zero, plus a cushion */
function setOpeningBalances(state: BankingState) {
  const cushion: Record<string, number> = {
    [ACCOUNT.operating]: 18_000,
    [ACCOUNT.riel]: 24_000_000,
    [ACCOUNT.kampotBank]: 3_500,
    [ACCOUNT.wallet]: 450,
    [ACCOUNT.oldSavings]: 0,
  };
  for (const account of state.accounts) {
    let running = 0;
    let min = 0;
    const txs = state.transactions
      .filter((t) => t.financial_account_id === account.financial_account_id && t.status === "POSTED")
      .sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
    for (const tx of txs) {
      running += effectOf(tx, account);
      min = Math.min(min, running);
    }
    const base = cushion[account.financial_account_id] ?? (account.currency === "KHR" ? 400_000 : 250);
    const raw = base - min;
    account.starting_balance = account.currency === "KHR" ? Math.ceil(raw / 1000) * 1000 : Math.ceil(raw / 10) * 10;
  }
}

type StatementPlan = {
  account: string;
  offset: number;
  status: ReconStatus | "NOT_STARTED";
};

const STATEMENTS: StatementPlan[] = [
  { account: ACCOUNT.operating, offset: 3, status: "SIGNED_OFF" },
  { account: ACCOUNT.operating, offset: 2, status: "SUBMITTED" },
  { account: ACCOUNT.operating, offset: 1, status: "IN_PROGRESS" },
  { account: ACCOUNT.riel, offset: 2, status: "SIGNED_OFF" },
  { account: ACCOUNT.riel, offset: 1, status: "NOT_STARTED" },
  { account: ACCOUNT.kampotBank, offset: 3, status: "SIGNED_OFF" },
  { account: ACCOUNT.kampotBank, offset: 2, status: "SIGNED_OFF" },
  { account: ACCOUNT.kampotBank, offset: 1, status: "RETURNED" },
  { account: ACCOUNT.wallet, offset: 1, status: "NOT_STARTED" },
];

/** How a bank prints a record on its statement */
export const bankText = (description: string) =>
  description
    .replace(/[–—·]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

export const nextDay = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

function seedStatements(state: BankingState) {
  const r = rng("banking:statements");
  for (const plan of STATEMENTS) {
    const account = state.accounts.find((a) => a.financial_account_id === plan.account)!;
    const month = monthKey(plan.offset);
    const { from, to } = monthBounds(month);
    const key = `${account.financial_account_id}:${month}`;
    const importId = stableId(`statement-import:${key}`);
    const lines: StatementLine[] = [];
    const line = (n: number, partial: Partial<StatementLine> & Pick<StatementLine, "transaction_date" | "description" | "amount">): StatementLine => ({
      bank_transaction_id: stableId(`statement-line:${key}:${n}`),
      import_job_id: importId,
      financial_account_id: account.financial_account_id,
      reference_number: null,
      balance: null,
      currency: account.currency,
      reconciliation_status: "UNMATCHED",
      suggestion_status: null,
      suggested_transaction_id: null,
      matched_transaction_id: null,
      is_exception: false,
      exception_note: null,
      is_duplicate: false,
      is_excluded: false,
      business_category_id: null,
      ...partial,
    });

    const booked = state.transactions
      .filter((t) => t.financial_account_id === account.financial_account_id && t.status === "POSTED" && t.transaction_date >= from && t.transaction_date <= to)
      .sort((a, b) => a.transaction_date.localeCompare(b.transaction_date));
    booked.forEach((tx, i) => {
      const amount = tx.transaction_type === "EXPENSE" ? -tx.original_amount : tx.original_amount;
      // Banks often post a deposit a day later; keep it inside the month
      const date = tx.transaction_type === "INCOME" && nextDay(tx.transaction_date) <= to && r.chance(0.4) ? nextDay(tx.transaction_date) : tx.transaction_date;
      const base = { transaction_date: date, description: bankText(tx.description), amount, reference_number: tx.reference_number };
      const settled = plan.status === "SIGNED_OFF" || plan.status === "SUBMITTED" || plan.status === "RETURNED";
      if (settled || (plan.status === "IN_PROGRESS" && r.chance(0.6))) {
        lines.push(line(i, { ...base, reconciliation_status: "MATCHED", matched_transaction_id: tx.transaction_id, suggestion_status: tx.source === "BANK_IMPORT" ? null : "ACCEPTED", suggested_transaction_id: tx.source === "BANK_IMPORT" ? null : tx.transaction_id }));
      } else {
        lines.push(line(i, { ...base, suggestion_status: "PENDING", suggested_transaction_id: tx.transaction_id }));
      }
    });

    // Lines that are on the statement but not in the books
    let n = 100;
    const at = (day: number) => dayOf(month, day);
    if (plan.status === "SIGNED_OFF" && plan.account === ACCOUNT.operating) {
      lines.push(line(n++, { transaction_date: at(15), description: "CARD AUTHORISATION HOLD", amount: -45, reference_number: "HLD88120", is_excluded: true }));
      lines.push(line(n++, { transaction_date: at(16), description: "CARD AUTHORISATION HOLD RELEASED", amount: 45, reference_number: "HLD88120", is_excluded: true }));
    }
    if (plan.status === "IN_PROGRESS") {
      lines.push(line(n++, { transaction_date: at(30), description: "INTEREST CREDIT", amount: 3.12 }));
      lines.push(line(n++, { transaction_date: at(19), description: "SMS BANKING FEE", amount: -1, business_category_id: FIN_CATEGORY.bankFees }));
      lines.push(line(n++, { transaction_date: at(24), description: "INCOMING TRANSFER FROM LINA KIM", amount: 64.5, reference_number: "FT77310" }));
      lines.push(line(n++, { transaction_date: at(12), description: "POS PURCHASE 4471 PHNOM PENH", amount: -38.5, is_exception: true, exception_note: "Not ours as far as we know – asked the bank for details." }));
    }
    if (plan.status === "RETURNED") {
      lines.push(line(n++, { transaction_date: at(14), description: "CHEQUE 000123", amount: -120, reference_number: "CHQ000123", is_exception: true, exception_note: "Cheque not in our records – waiting for the bank's copy." }));
    }
    if (plan.status === "NOT_STARTED") {
      // The export repeated one line
      const twice = lines.find((l) => l.amount > 0);
      if (twice) lines.push(line(n++, { transaction_date: twice.transaction_date, description: twice.description, amount: twice.amount, reference_number: twice.reference_number, is_duplicate: true }));
      const amt = account.currency === "KHR" ? 20_500 : 7.5;
      lines.push(line(n++, { transaction_date: at(26), description: account.currency === "KHR" ? "SERVICE CHARGE" : "WALLET CASH-OUT FEE", amount: -amt }));
    }

    lines.sort((a, b) => a.transaction_date.localeCompare(b.transaction_date) || a.bank_transaction_id.localeCompare(b.bank_transaction_id));
    const counted = lines.filter((l) => !l.is_duplicate);
    const offBook = counted.filter((l) => !l.matched_transaction_id && !l.suggested_transaction_id).reduce((s, l) => s + l.amount, 0);
    const closing = roundFor(account.currency, bookBalance(state, account, to) + offBook);
    const opening = roundFor(account.currency, closing - counted.reduce((s, l) => s + l.amount, 0));
    let running = opening;
    for (const l of lines) {
      if (!l.is_duplicate) running = roundFor(account.currency, running + l.amount);
      l.balance = running;
    }
    state.lines.push(...lines);

    const received = daysAgo(Math.max(1, plan.offset * 30 - 32), 14);
    const fileName = `${account.account_name.replace(/[^A-Za-z0-9]+/g, "-")}-${month}.pdf`;
    state.imports.push({
      import_job_id: importId,
      financial_account_id: account.financial_account_id,
      period_start: from,
      period_end: to,
      received_at: received,
      file: {
        file_name: fileName,
        url: sampleDocumentUrl(`${account.account_name} – ${month}`, [
          `Statement period ${from} to ${to}`,
          `Opening balance ${opening.toLocaleString("en-US")} ${account.currency}`,
          ...lines.slice(0, 14).map((l) => `${l.transaction_date}  ${l.description.slice(0, 28)}  ${l.amount.toLocaleString("en-US")}`),
          `Closing balance ${closing.toLocaleString("en-US")} ${account.currency}`,
        ], "pdf"),
      },
      created_by_user_id: account.branch_id === BRANCH.kampot ? USER.kampot : USER.owner,
    });

    if (plan.status === "NOT_STARTED") continue;
    const preparer = account.branch_id === BRANCH.kampot ? USER.kampot : USER.owner;
    const submitted = plan.status === "IN_PROGRESS" ? null : daysAgo(Math.max(1, plan.offset * 30 - 36), 16);
    state.reconciliations.push({
      reconciliation_id: stableId(`reconciliation:${key}`),
      financial_account_id: account.financial_account_id,
      import_job_id: importId,
      period_start: from,
      period_end: to,
      statement_opening_balance: opening,
      statement_closing_balance: closing,
      status: plan.status,
      review_note: plan.status === "RETURNED" ? "The 120.00 cheque on the 14th isn't explained yet. Please check it with the bank before resubmitting." : null,
      reopen_reason: null,
      prepared_by_user_id: preparer,
      signed_off_by_user_id: plan.status === "SIGNED_OFF" ? USER.owner : null,
      submitted_at: submitted,
      signed_off_at: plan.status === "SIGNED_OFF" ? daysAgo(Math.max(1, plan.offset * 30 - 38), 11) : null,
      created_at: received,
    });
  }
}

function seedRules(): CategoryRule[] {
  const rule = (key: string, match_type: MatchType, match_text: string, category: string, applied: number, age: number, active = true): CategoryRule => ({
    business_category_rule_id: stableId(`category-rule:${key}`),
    match_type,
    match_text,
    business_category_id: category,
    is_active: active,
    created_by_user_id: USER.owner,
    created_at: daysAgo(age, 11),
    applied_count: applied,
  });
  return [
    rule("account-fee", "CONTAINS", "Monthly account fee", FIN_CATEGORY.bankFees, 11, 190),
    rule("power", "CONTAINS", "City Power", FIN_CATEGORY.utilities, 17, 185),
    rule("khqr", "STARTS_WITH", "KHQR settlement", FIN_CATEGORY.sales, 12, 170),
    rule("beverage", "CONTAINS", "Angkor Beverage", FIN_CATEGORY.inventory, 18, 160),
    rule("sms-fee", "EQUALS", "SMS banking fee", FIN_CATEGORY.bankFees, 0, 40, false),
  ];
}

function seed(db: DemoDb): BankingState {
  const accounts = seedAccounts();
  const state: BankingState = {
    accounts,
    transactions: seedTransactions(db, accounts),
    imports: [],
    lines: [],
    reconciliations: [],
    rules: seedRules(),
    categoryMeta: {
      [FIN_CATEGORY.sales]: { description: "Takings from the shops, cash, KHQR and card", updated_at: daysAgo(300) },
      [FIN_CATEGORY.inventory]: { description: "Stock bought from suppliers for resale", updated_at: daysAgo(300) },
      [FIN_CATEGORY.transfer]: { description: "Money moved between the business's own accounts", updated_at: daysAgo(400) },
      [FIN_CATEGORY.uncategorised]: { description: "Records that still need a category", updated_at: daysAgo(400) },
    },
    categoryRequests: [],
  };
  setOpeningBalances(state);
  seedStatements(state);
  return state;
}

/** This sandbox's banking records (seeded on first use). Other domains may read them, and add transactions with `recordTransaction`. */
export const bankingState = (db: DemoDb) => domainState<BankingState>(db, "banking", seed);
