import { phnomPenhDay } from "@/lib/format";
import type { AccountType, Currency, FinancialAccountRow } from "@/lib/types/financial-accounts";
import type { CategorisationRule, ImportStep, Reconciliation, ReconciliationLabel, ReconciliationStatus, StatementImport, StatementLine } from "@/lib/types/banking";
import type { TransactionRow } from "@/lib/types/transactions";
import { common, fill, suggestion, type MessageId } from "./content";

// 13 whole digits, like every other amount (MAX_MONEY); 16 would also lose precision in JavaScript
export const MAX_WHOLE_DIGITS = 13;
export const decimalsOf = (currency: Currency) => (currency === "KHR" ? 0 : 2);

export function roundHalfUp(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const scaled = Math.abs(value) * factor;
  // a tiny nudge keeps 1.005 → 1.01 despite binary floats
  const rounded = Math.floor(scaled + 0.5 + 1e-9);
  return (Math.sign(value) * rounded) / factor;
}

export function convert(amount: number, from: Currency, to: Currency, rate: number | null | undefined): number | null {
  if (from === to) return amount;
  if (!rate || rate <= 0) return null;
  return roundHalfUp(from === "USD" ? amount * rate : amount / rate, decimalsOf(to));
}

/** Adds amounts in minor units, so USD cents never drift */
export function sumAmounts(values: number[], currency: Currency = "USD"): number {
  const factor = currency === "KHR" ? 1 : 100;
  return values.reduce((total, v) => total + Math.round(v * factor), 0) / factor;
}

export const usdEquivalent = (amount: number, currency: Currency, rate: number): number => convert(amount, currency, "USD", rate) ?? 0;

export function parseAmount(text: string): number {
  const cleaned = text.trim().replace(/,/g, "");
  if (cleaned === "" || !/^-?\d*\.?\d*$/.test(cleaned) || cleaned === "." || cleaned === "-") return NaN;
  return Number(cleaned);
}

export const amountOf = (text: string): number => (text.trim() === "" ? 0 : parseAmount(text));

export function amountError(text: string, currency: Currency): MessageId | null {
  const trimmed = text.trim().replace(/,/g, "");
  if (trimmed === "") return null;
  const formatError: MessageId = currency === "KHR" ? "M63" : "M64";
  if (!/^-?\d*\.?\d*$/.test(trimmed) || trimmed === "." || trimmed === "-") return trimmed.startsWith("-") ? "M32" : formatError;
  if (trimmed.startsWith("-")) return "M32";
  const [whole, fraction = ""] = trimmed.split(".");
  if (currency === "KHR" && fraction.length > 0) return "M63";
  if (currency === "USD" && fraction.length > 2) return "M64";
  if (whole.replace(/^0+/, "").length > MAX_WHOLE_DIGITS) return "M37";
  return null;
}

export const acceptsAmountInput = (text: string, currency: Currency): boolean => (currency === "KHR" ? /^\d*$/ : /^\d*\.?\d{0,2}$/).test(text);

export const cleanAmountPaste = (text: string): string => text.replace(/[\s,]/g, "");

export const todayIso = () => phnomPenhDay(new Date());
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** `2026-09-01` for any date of that month */
export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const currentMonth = () => monthStart(todayIso());

export function previousMonth(period: string): string {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, "0")}-01`;
}
export function nextMonth(period: string): string {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}
export const lastDayOf = (period: string): string => {
  const year = Number(period.slice(0, 4));
  const month = Number(period.slice(5, 7));
  return `${period.slice(0, 8)}${String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0")}`;
};

/** `September 2026` */
export const monthLabel = (period: string) => `${MONTH_NAMES[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
/** `September` */
export const monthName = (period: string) => MONTH_NAMES[Number(period.slice(5, 7)) - 1];
/** `1–30 Sep 2026` is built by formatDateRange; this is the period's first and last day */
export const periodRange = (period: string) => [period, lastDayOf(period)] as const;

export const daysBetween = (a: string, b: string) => Math.round(Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);

export function firstImportedMonth(imports: Pick<StatementImport, "financial_account_id" | "period_month" | "import_status">[], accountIds: string[]): string | null {
  const months = imports.filter((i) => accountIds.includes(i.financial_account_id) && i.import_status !== "FAILED").map((i) => i.period_month);
  return months.length === 0 ? null : months.reduce((first, month) => (month < first ? month : first));
}

/** How many months before the current one a statement can be imported for. */
const IMPORT_MONTHS_BACK = 12;

/** The current month and the 12 before it, newest first; never a month before the first import once one is signed off. */
export function allowedPeriods(history: { first_imported_month: string | null; has_signed_off: boolean } = { first_imported_month: null, has_signed_off: false }): string[] {
  const last = currentMonth();
  let first = last;
  for (let i = 0; i < IMPORT_MONTHS_BACK; i++) first = previousMonth(first);
  const floor = history.has_signed_off && history.first_imported_month !== null && history.first_imported_month > first ? history.first_imported_month : first;
  const out: string[] = [];
  for (let month = last; month >= floor; month = previousMonth(month)) out.push(month);
  return out;
}

/** The longest account name the finance service stores (financial_accounts.account_name is varchar(50)) */
export const ACCOUNT_NAME_MAX = 50;

export type AccountFormValues = {
  account_type: AccountType;
  account_name: string;
  currency: Currency;
  /** "" = business-wide */
  branch_id: string;
  opening_balance: string;
  opening_balance_usd: string;
  opening_balance_khr: string;
};

export const emptyAccountForm = (): AccountFormValues => ({
  account_type: "BANK_ACCOUNT",
  account_name: "",
  currency: "USD",
  branch_id: "",
  opening_balance: "",
  opening_balance_usd: "",
  opening_balance_khr: "",
});

export type AccountFormErrors = Partial<Record<keyof AccountFormValues, MessageId>>;

export function validateAccountForm(values: AccountFormValues, editing = false): AccountFormErrors {
  const errors: AccountFormErrors = {};
  const till = values.account_type === "CASH_TILL";
  const name = values.account_name.trim();
  if (name === "") errors.account_name = "M14";
  else if (name.length > ACCOUNT_NAME_MAX) errors.account_name = "M34";
  if (till && values.branch_id === "") errors.branch_id = "M67";
  if (editing) return errors;
  if (till) {
    const usd = amountError(values.opening_balance_usd, "USD");
    if (usd) errors.opening_balance_usd = usd;
    const khr = amountError(values.opening_balance_khr, "KHR");
    if (khr) errors.opening_balance_khr = khr;
  } else {
    const balance = amountError(values.opening_balance, values.currency);
    if (balance) errors.opening_balance = balance;
  }
  return errors;
}

export const withAccountType = (values: AccountFormValues, account_type: AccountType): AccountFormValues => ({ ...values, account_type, branch_id: account_type === "CASH_TILL" ? "" : values.branch_id });

export const normalise = (text: string) => text.trim().toLowerCase();

/** The account's name, followed by its last 4 digits when it has them (accounts made now don't) */
export const accountLabel = (name: string, last4: string | null | undefined) => (last4 ? fill(common.accountOption, { account: name, last4 }) : name);

export const accountKey = (account: FinancialAccountRow) => account.till_group_id ?? account.financial_account_id;

export type AccountUnit = {
  id: string;
  /** One row, or a till's USD row then KHR row */
  rows: FinancialAccountRow[];
  /** The row whose fields describe the unit: the USD row of a till */
  head: FinancialAccountRow;
};

export function unitsOf(accounts: FinancialAccountRow[]): AccountUnit[] {
  const out: AccountUnit[] = [];
  const seen = new Map<string, AccountUnit>();
  for (const account of accounts) {
    const id = accountKey(account);
    const existing = seen.get(id);
    if (existing) {
      existing.rows.push(account);
      existing.rows.sort((a, b) => (a.currency === b.currency ? 0 : a.currency === "USD" ? -1 : 1));
      existing.head = existing.rows[0];
    } else {
      const unit = { id, rows: [account], head: account };
      seen.set(id, unit);
      out.push(unit);
    }
  }
  return out;
}

const TYPE_ORDER: Record<AccountType, number> = { BANK_ACCOUNT: 0, MOBILE_WALLET: 1, CASH_TILL: 2 };
const byText = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

export const sortUnits = (units: AccountUnit[]): AccountUnit[] =>
  [...units].sort((a, b) => TYPE_ORDER[a.head.account_type] - TYPE_ORDER[b.head.account_type] || byText(a.head.account_name, b.head.account_name));

export function sortQueue<T extends { line: StatementLine; account_name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.line.line_date < b.line.line_date ? 1 : a.line.line_date > b.line.line_date ? -1 : 0) || byText(a.account_name, b.account_name) || byText(a.line.statement_line_id, b.line.statement_line_id));
}

export type LabelFacts = {
  unit: AccountUnit;
  /** The account's reconciliations, any order */
  reconciliations: Reconciliation[];
  /** Lines of its imports not yet Fixed, per month (the "N lines need review" count) */
  review_count: number;
  till_status: "BALANCED" | "NOT_BALANCED" | null;
};

export function reconciliationLabel(facts: LabelFacts): ReconciliationLabel {
  const { unit, reconciliations } = facts;
  if (!unit.head.is_active) return { kind: "DEACTIVATED" };
  if (unit.head.account_type === "CASH_TILL") {
    if (facts.till_status === "BALANCED") return { kind: "TILL_BALANCED" };
    if (facts.till_status === "NOT_BALANCED") return { kind: "TILL_NOT_BALANCED" };
    return { kind: "NONE" };
  }
  if (reconciliations.some((r) => r.status === "RETURNED")) return { kind: "RETURNED" };
  if (reconciliations.some((r) => r.status === "SUBMITTED")) return { kind: "SUBMITTED" };
  if (facts.review_count > 0) return { kind: "NEEDS_REVIEW", count: facts.review_count };
  const signed = reconciliations.filter((r) => r.status === "SIGNED_OFF").sort((a, b) => (a.period_month < b.period_month ? 1 : -1))[0];
  if (signed) return { kind: "RECONCILED", date: lastDayOf(signed.period_month) };
  return { kind: "NONE" };
}

export function signOffBlocker(rec: Reconciliation, reconciliations: Reconciliation[], imports: Pick<StatementImport, "financial_account_id" | "period_month" | "import_status">[]): string | null {
  const first = firstImportedMonth(imports, [rec.financial_account_id]);
  const start = first !== null && first < rec.period_month ? first : rec.period_month;
  for (let month = start; month < rec.period_month; month = nextMonth(month)) {
    const signed = reconciliations.find((r) => r.financial_account_id === rec.financial_account_id && r.period_month === month)?.status === "SIGNED_OFF";
    if (!signed) return month;
  }
  return null;
}

export function isLatestSigned(rec: Reconciliation, siblings: Reconciliation[]): boolean {
  if (rec.status !== "SIGNED_OFF") return false;
  return !siblings.some((r) => r.financial_account_id === rec.financial_account_id && r.status === "SIGNED_OFF" && r.period_month > rec.period_month);
}

// ---- Lines: confidence, suggestions, duplicates, matches, balances ---------------------------------------
export const HIGH_CONFIDENCE = 80;

export const isRuleSuggestion = (line: Pick<StatementLine, "applied_rule_id">) => line.applied_rule_id !== null;

export const isHighConfidence = (line: SuggestionFacts) =>
  line.suggested_category_id !== null && (isRuleSuggestion(line) || (line.suggestion_confidence ?? 0) >= HIGH_CONFIDENCE);

export type SuggestionKind = "RULE" | "PERCENT" | "CHECK" | "NONE";
export type SuggestionFacts = Pick<StatementLine, "suggested_category_id" | "applied_rule_id" | "suggestion_confidence">;

export function suggestionKind(line: SuggestionFacts): SuggestionKind {
  if (line.suggested_category_id === null) return "NONE";
  if (isRuleSuggestion(line)) return "RULE";
  return (line.suggestion_confidence ?? 0) >= HIGH_CONFIDENCE ? "PERCENT" : "CHECK";
}

export function suggestionLabel(line: SuggestionFacts): string {
  switch (suggestionKind(line)) {
    case "RULE":
      return suggestion.rule;
    case "PERCENT":
      return suggestion.suggested;
    case "CHECK":
      return suggestion.check;
    default:
      return suggestion.none;
  }
}

export const hasSuggestion = (line: StatementLine) => line.suggested_category_id !== null;

export const isAcceptable = (line: StatementLine) => !line.is_duplicate && hasSuggestion(line) && line.match_status !== "SUGGESTED";

export function ruleFor(description: string, rules: CategorisationRule[]): CategorisationRule | null {
  const text = description.toLowerCase();
  const matching = rules.filter((rule) => rule.is_active && text.includes(rule.match_text.toLowerCase()));
  if (matching.length === 0) return null;
  return matching.reduce((newest, rule) => (rule.created_at >= newest.created_at ? rule : newest));
}

export const isDuplicateOf = (line: Pick<StatementLine, "line_date" | "amount" | "reference_number">, other: Pick<StatementLine, "line_date" | "amount" | "reference_number">) =>
  line.line_date === other.line_date && line.amount === other.amount && (line.reference_number ?? "") === (other.reference_number ?? "");

export function isSuggestedMatch(line: Pick<StatementLine, "line_date" | "amount">, record: { date: string; amount: number }): boolean {
  return line.amount === record.amount && daysBetween(line.line_date, record.date) <= 3;
}

export const isResolved = (line: StatementLine) => line.match_status === "MATCHED" || (line.match_status === "NEW" && line.transaction_category_id !== null);

export type Balances = { statement_closing: number; book_closing: number; difference: number };

export function balancesOf(opening: number, lines: StatementLine[], account: Pick<FinancialAccountRow, "opening_balance_date" | "currency">): Balances {
  const counted = lines.filter((line) => !line.is_duplicate);
  const statement_closing = sumAmounts([opening, ...counted.map((l) => l.amount)], account.currency);
  const book_closing = sumAmounts([opening, ...counted.filter(isResolved).map((l) => l.amount)], account.currency);
  return { statement_closing, book_closing, difference: sumAmounts([statement_closing, -book_closing], account.currency) };
}

export const needsActionLine = (line: StatementLine) => !line.is_duplicate && (line.match_status === "SUGGESTED" || line.match_status === "UNMATCHED" || line.transaction_category_id === null);

export const needsAction = (lines: StatementLine[]) => lines.filter(needsActionLine).length;

/** The lines a reconcile run counts: no duplicates, none before As of */
export const reconcileLines = (lines: StatementLine[]) => lines.filter((l) => !l.is_duplicate);

export function monthReviewCount(lines: StatementLine[], step: ImportStep): number {
  const counted = reconcileLines(lines);
  return step === "RECONCILE" ? needsAction(counted) : counted.filter((l) => l.review_status !== "FIXED").length;
}

export function accountReviewCount(months: { import_status: StatementImport["import_status"]; current_step: ImportStep; lines: StatementLine[] }[]): number {
  return months.filter((month) => month.import_status !== "FAILED" && month.import_status !== "COMPLETED").reduce((sum, month) => sum + monthReviewCount(month.lines, month.current_step), 0);
}

export const isNeedReviewLine = (line: StatementLine) => !line.is_duplicate && line.transaction_category_id === null && !isHighConfidence(line);

export const canComplete = (difference: number, action: number) => difference === 0 && action === 0;

export const reviewStatusOf = (line: StatementLine): StatementLine["review_status"] =>
  line.transaction_category_id !== null ? (line.match_status === "SUGGESTED" ? "TO_CONFIRM" : "FIXED") : hasSuggestion(line) ? "TO_CONFIRM" : "NEEDS_CATEGORY";

export const wouldPost = (line: StatementLine, alreadyPosted: boolean) => !line.is_duplicate && !alreadyPosted && line.match_status !== "MATCHED" && line.match_status !== "SUGGESTED";

export const isLockedStatus = (status: ReconciliationStatus | null | undefined) => status === "SUBMITTED" || status === "SIGNED_OFF";

export function reconciliationStatusOf(transaction: Pick<TransactionRow, "transaction_id" | "statement_line_id">, lines: StatementLine[]): TransactionRow["reconciliation_status"] {
  if (transaction.statement_line_id !== null) return "MATCHED";
  const linked = lines.filter((l) => l.matched_record_type === "TRANSACTION" && l.matched_record_id === transaction.transaction_id);
  if (linked.some((l) => l.match_status === "MATCHED")) return "MATCHED";
  if (linked.some((l) => l.match_status === "SUGGESTED")) return "NEEDS_REVIEW";
  return "UNMATCHED";
}

export const byCount = <T,>(count: number, many: T, one: T): T => (count === 1 ? one : many);

export const countText = (count: number, many: string, one: string, values: Record<string, string | number> = {}) => fill(byCount(count, many, one), { ...values, count });

/** Bytes as `3.4 KB` / `1.2 MB` */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return fill(common.fileBytes, { value: bytes });
  if (bytes < 1024 * 1024) return fill(common.fileKb, { value: roundHalfUp(bytes / 1024, 1).toFixed(1) });
  return fill(common.fileMb, { value: roundHalfUp(bytes / (1024 * 1024), 1).toFixed(1) });
}

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const MAX_FILE_NAME = 255;

export const characterCount = (text: string) => [...text].length;

export const MAX_RULE_TEXT = 100;
export const MAX_RETURN_REASON = 500;

export const cutToCharacters = (text: string, limit: number) => [...text].slice(0, limit).join("");

export type FileProblem = "TYPE" | "TOO_LARGE" | "NAME_TOO_LONG" | "UNREADABLE" | "CURRENCY_MISMATCH";

export const extensionOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
};

export function currencyToken(name: string): Currency | null {
  for (const token of name.toLowerCase().split(/[_\-. ]+/)) {
    if (token === "usd") return "USD";
    if (token === "khr") return "KHR";
  }
  return null;
}

export function fileProblem(name: string, size: number, accountCurrency: Currency): FileProblem | null {
  const ext = extensionOf(name);
  if (ext !== "csv" && ext !== "xlsx") return "TYPE";
  if (size > MAX_FILE_BYTES) return "TOO_LARGE";
  if (characterCount(name) > MAX_FILE_NAME) return "NAME_TOO_LONG";
  const token = currencyToken(name);
  if (token !== null && token !== accountCurrency) return "CURRENCY_MISMATCH";
  return null;
}
