import type { StatusTone } from "@/components/shared/status-badge";
import type { DisplayedStatus } from "@/lib/finance-figures";
import { formatDay } from "@/lib/format";
import { MAX_MONEY, convert, formatMoney, parseMoney } from "@/lib/money";
import type { PaymentMethod } from "@/lib/types/bills";
import { decimalsOf } from "@/lib/money";
import type { User } from "@/lib/types/authentication";
import type { Currency, FinancialAccount } from "@/lib/types/financial-accounts";
import { fileKind, type FileKind } from "./file-signature";
import { billDetails, billForm, categoriesPage, fill, payments, receiptForm } from "./content";

const TONES: Record<string, StatusTone> = {
  DRAFT: "neutral",
  OPEN: "info",
  PARTIALLY_PAID: "warning",
  OVERDUE: "danger",
  PAID: "success",
  CANCELLED: "neutral",
  NEEDS_REVIEW: "warning",
  POSSIBLE_DUPLICATE: "danger",
  POSTED: "success",
  REVERSED: "neutral",
  SUBMITTED: "info",
  RETURNED: "warning",
  SIGNED_OFF: "success",
  ACCEPTED: "success",
  MATCHED: "success",
  UNRECONCILED: "neutral",
  SUGGESTED: "info",
  UNMATCHED: "warning",
  DISCREPANCY: "danger",
  EXCLUDED: "neutral",
  INACTIVE: "neutral",
};

export const toneOf = (status: string): StatusTone => TONES[status] ?? "neutral";

export const LIMITS = {
  supplier: 100, // bills.supplier_name
  vendor: 100, // receipts.vendor_name
  billNumber: 50, // bills.bill_number
  receiptNumber: 50, // receipts.receipt_number
  reference: 50, // bill_payments.reference_number
  description: 200, // bill_lines.description
  categoryName: 100, // financial_categories.category_name
  matchText: 100, // categorization_rules.match_text
  note: 500, // Reasons and notes use the same limit.
} as const;

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type Reason = "REQUIRED" | "TOO_LONG" | "TOO_LARGE" | "NOT_POSITIVE" | "NO_LINES" | "FUTURE_DATE" | "BEFORE_BILL_DATE" | "INACTIVE" | "BAD_LINE" | "BAD_LINE_KHR" | "BAD_RATE" | "BAD_DATE" | "WHOLE_RIEL" | "TWO_DECIMALS";

/** The character limit each text field states when it is too long */
const MAX_OF: Record<string, number> = { supplier_name: 100, bill_number: 50, reference_number: 50, payment_reference: 50 };
export type FieldErrors = Record<string, Reason>;

/** The text shown for a field validation reason */
export function reasonMessage(field: string, reason: Reason, ctx: { label?: string; bill_date?: string | null; receipt?: boolean; choose?: boolean } = {}): string {
  const label = ctx.label ?? field;
  switch (reason) {
    case "REQUIRED":
      if (field === "bill_number") return billForm.billNumberRequired;
      if (field === "financial_account_id" && ctx.receipt) return receiptForm.noAccount;
      if (field === "category_name") return categoriesPage.nameRequired;
      if (field === "cancel_reason") return billDetails.cancelDialog.empty;
      if (field === "reversal_reason") return payments.reverseDialog.empty;
      return fill(ctx.choose ? billForm.choose : billForm.enter, { field: label });
    case "TOO_LONG":
      return MAX_OF[field] ? fill(billForm.tooLongMax, { max: MAX_OF[field] }) : billForm.tooLong;
    case "BAD_LINE":
      return billForm.badLine;
    case "BAD_LINE_KHR":
      return billForm.badLineKhr;
    case "BAD_RATE":
      return billForm.badRate;
    case "BAD_DATE":
      return billForm.badDate;
    case "WHOLE_RIEL":
      return billForm.wholeRiel;
    case "TWO_DECIMALS":
      return billForm.twoDecimals;
    case "TOO_LARGE":
      return billForm.tooLarge;
    case "NOT_POSITIVE":
      return fill(billForm.enter, { field: label });
    case "NO_LINES":
      return billForm.noLines;
    case "FUTURE_DATE":
      return ctx.receipt ? receiptForm.futureDate : payments.futureDate;
    case "BEFORE_BILL_DATE":
      if (field === "due_date") return fill(billForm.dueBeforeBill, { date: ctx.bill_date ? formatDay(ctx.bill_date) : "" });
      return fill(payments.beforeBill, { date: ctx.bill_date ? formatDay(ctx.bill_date) : "" });
    case "INACTIVE":
      return fill(billForm.choose, { field: label });
  }
}

/** A typed amount in the currency's decimals: null when it isn't an amount; above `MAX_MONEY` is null too, so use `amountReason` for the reason */
export const parseAmount = (text: string, currency: Currency) => parseMoney(text, decimalsOf(currency));

/** `REQUIRED` when blank, `TOO_LARGE` above the cap, `NOT_POSITIVE` when not a positive number */
export function amountReason(text: string, currency: Currency): Reason | null {
  const value = text.trim();
  if (value === "") return "REQUIRED";
  const plain = new RegExp(decimalsOf(currency) === 0 ? "^\\d+$" : "^(\\d+(\\.\\d*)?|\\.\\d+)$");
  // A number with too many decimals says so ("Use whole riel" / "Use at most 2 decimals"), not "Enter the amount"
  const tooPrecise = () => (decimalsOf(currency) === 0 ? "WHOLE_RIEL" : "TWO_DECIMALS");
  if (!plain.test(value)) return /^(\d+\.\d+|\.\d+)$/.test(value) ? tooPrecise() : "NOT_POSITIVE";
  const number = Number(value);
  if (number > MAX_MONEY) return "TOO_LARGE";
  if (parseAmount(value, currency) === null) return number > 0 ? tooPrecise() : "NOT_POSITIVE";
  return number > 0 ? null : "NOT_POSITIVE";
}

export const tooLong = (text: string, max: number) => text.trim().length > max;

export const isFutureDate = (day: string, today: string) => day > today;
/** A real calendar day as YYYY-MM-DD: "2026-02-31" is refused (Date.parse would roll it into March) */
export const isDay = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
};

export type BillValues = {
  supplier_name: string;
  bill_number: string;
  bill_date: string;
  due_date: string;
  branch_id: string;
  category_id: string;
  currency: Currency;
  tax_rate: string;
  lines: { description: string; quantity: string; unit_price: string }[];
};

export function billErrors(values: BillValues, mode: "DRAFT" | "OPEN"): FieldErrors {
  const out: FieldErrors = {};
  if (values.supplier_name.trim() === "") out.supplier_name = "REQUIRED";
  else if (tooLong(values.supplier_name, LIMITS.supplier)) out.supplier_name = "TOO_LONG";
  // The bill number is marked required (it is printed on every supplier bill)
  if (values.bill_number.trim() === "") out.bill_number = "REQUIRED";
  else if (values.bill_number.trim().length > LIMITS.billNumber) out.bill_number = "TOO_LONG";
  // The connected finance API requires bill and due dates, a category, and at
  // least one line for both draft and confirmed bills.
  if (values.bill_date === "") out.bill_date = "REQUIRED";
  else if (!isDay(values.bill_date)) out.bill_date = "BAD_DATE";
  if (values.due_date === "") out.due_date = "REQUIRED";
  else if (!isDay(values.due_date)) out.due_date = "BAD_DATE";
  if (values.category_id === "") out.category_id = "REQUIRED";
  if (values.tax_rate.trim() !== "" && !validRate(values.tax_rate)) out.tax_rate = "BAD_RATE";
  // Every line with anything typed must be whole: one good line no longer lets a bad one (negative, text) through
  const typed = values.lines.filter((line) => line.description.trim() !== "" || line.unit_price.trim() !== "" || line.quantity.trim() !== "");
  const amounts = typed.map((line) => amountReason(line.unit_price, values.currency));
  if (amounts.includes("TOO_LARGE")) out.lines = "TOO_LARGE";
  else if (typed.length === 0) out.lines = "NO_LINES";
  else if (amounts.some((reason) => reason !== null) || typed.some((line) => !validQuantity(line.quantity))) out.lines = decimalsOf(values.currency) === 0 ? "BAD_LINE_KHR" : "BAD_LINE";
  void mode;
  return out;
}

/** A quantity above 0 with at most 3 decimals (the database keeps numeric(12,3)) */
const validQuantity = (text: string) => /^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(text.trim()) && Number(text) > 0 && Number(text) < 1e9;

/** A rate from 0 to 100 with at most 2 decimals */
const validRate = (text: string) => /^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(text.trim()) && Number(text) <= 100;

export const dueBeforeBill = (bill_date: string, due_date: string) => bill_date !== "" && due_date !== "" && due_date < bill_date;

export type PaymentValues = { payment_date: string; amount: string; currency: Currency; reference: string };

export function paymentErrors(values: PaymentValues, bill_date: string | null | undefined, today: string): FieldErrors {
  const out: FieldErrors = {};
  if (values.payment_date === "") out.payment_date = "REQUIRED";
  else if (isFutureDate(values.payment_date, today)) out.payment_date = "FUTURE_DATE";
  else if (bill_date && values.payment_date < bill_date) out.payment_date = "BEFORE_BILL_DATE";
  const amount = amountReason(values.amount, values.currency);
  if (amount) out.original_amount = amount;
  if (values.reference.trim().length > LIMITS.reference) out.reference_number = "TOO_LONG";
  return out;
}

export const accountFits = (account: Pick<FinancialAccount, "branch_id" | "is_business_wide">, bill_branch_id: string) => account.is_business_wide || account.branch_id === bill_branch_id;

export function defaultMethod(account_type: FinancialAccount["account_type"]): "CASH" | "BANK_TRANSFER" | "WALLET" {
  return account_type === "CASH_TILL" ? "CASH" : account_type === "MOBILE_WALLET" ? "WALLET" : "BANK_TRANSFER";
}

export function canPrepare(user: Pick<User, "role_name" | "branch_id"> | null, account: Pick<FinancialAccount, "branch_id" | "is_business_wide"> | undefined): boolean {
  if (user === null || account === undefined) return false;
  if (account.is_business_wide) return user.branch_id === null || user.branch_id === undefined;
  return user.branch_id !== null && user.branch_id !== undefined && user.branch_id === account.branch_id;
}

/** Names compare ignoring letter case and outer spaces */
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function ruleTextFrom(description: string): string {
  const cut = description.search(/\d/);
  return (cut === -1 ? description : description.slice(0, cut)).trim();
}

export type BillAction = "export" | "record_payment" | "view_payment" | "edit" | "cancel" | "delete";
export type BillActionItem = { action: BillAction; disabled?: "drafts_only" | "owner_only" };

export function billActions(status: DisplayedStatus, canCancel: boolean): { header: BillActionItem[]; menu: BillActionItem[] } {
  const cancel: BillActionItem = canCancel ? { action: "cancel" } : { action: "cancel", disabled: "owner_only" };
  switch (status) {
    case "DRAFT":
      return { header: [{ action: "delete" }, { action: "edit" }], menu: [] };
    case "CANCELLED":
      return { header: [{ action: "export" }], menu: [] };
    case "PAID":
      return { header: [{ action: "export" }, { action: "view_payment" }], menu: [{ action: "edit" }, cancel] };
    default:
      return { header: [{ action: "export" }, { action: "record_payment" }], menu: [{ action: "edit" }, cancel, { action: "delete", disabled: "drafts_only" }] };
  }
}

export type PaymentIssue = {
  field: "payment_date" | "original_amount" | "financial_account_id" | "reference_number";
  code: Reason | "ACCOUNT_WRONG_BRANCH" | "INSUFFICIENT_FUNDS" | "PAYMENT_TOO_LARGE";
};

export type PaymentCheckInput = {
  payment_date: string;
  /** The typed amount, as text, in `currency` */
  amount: string;
  currency: Currency;
  reference: string;
  bill: { currency: Currency; branch_id: string; bill_date?: string | null };
  ceiling: number;
  account: Pick<FinancialAccount, "branch_id" | "is_business_wide" | "currency" | "current_balance" | "is_active"> | null;
  /** Funds the payment may use: the account's balance, plus this payment's own amount when it is edited on the same account */
  funds: number;
  today: string;
  rate: number;
};

/** Every problem with a payment, in the order the dialog shows them; none means it can be saved */
export function paymentIssues(input: PaymentCheckInput): PaymentIssue[] {
  const out: PaymentIssue[] = [];
  const base = paymentErrors({ payment_date: input.payment_date, amount: input.amount, currency: input.currency, reference: input.reference }, input.bill.bill_date, input.today);
  if (base.payment_date) out.push({ field: "payment_date", code: base.payment_date });
  if (base.original_amount) out.push({ field: "original_amount", code: base.original_amount });
  if (base.reference_number) out.push({ field: "reference_number", code: base.reference_number });
  if (input.account === null) {
    out.push({ field: "financial_account_id", code: "REQUIRED" });
    return out;
  }
  if (!input.account.is_active) out.push({ field: "financial_account_id", code: "INACTIVE" });
  else if (!accountFits(input.account, input.bill.branch_id)) out.push({ field: "financial_account_id", code: "ACCOUNT_WRONG_BRANCH" });
  const value = parseAmount(input.amount, input.currency);
  if (!base.original_amount && value !== null) {
    if (convert(value, input.currency, input.bill.currency, input.rate) > input.ceiling) out.push({ field: "original_amount", code: "PAYMENT_TOO_LARGE" });
  }
  return out;
}

export const methodFor = (type: FinancialAccount["account_type"]): PaymentMethod => defaultMethod(type);

/** A photo or scan the AI service can read (its bill and receipt readers take images only, no PDF) */
export const isDocumentType = (name: string) => /\.(jpe?g|png|webp)$/i.test(name);
export const isStatementType = (name: string) => /\.(csv|pdf)$/i.test(name);

// ---- Receipts (spec RCT, plan §3 "The receipt JSON") ------------------------------------------------------

/** The save-time limits of a receipt; the server checks the same and answers `VALIDATION_FAILED` */
export const RECEIPT_LIMITS = {
  maxLines: 100,
  vendor: 100,
  receiptNumber: 50,
  description: 200,
  fileName: 255,
  /** The reason of a reversal, 1 to 500 characters */
  reason: 500,
  /** 10 MB, as the attachments endpoint */
  maxBytes: MAX_FILE_BYTES,
  /** Digits before and after the point */
  money: { int: 13, dec: 2 },
  quantity: { int: 12, dec: 3 },
  taxRate: { min: 0, max: 100, int: 3, dec: 2 },
  /** A receipt date is this day or later */
  earliestDate: "2000-01-01",
} as const;

/** The file picker's hint only: what a file is comes from its bytes (`fileKind`), never from its name or declared type */
export const RECEIPT_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf";

/**
 * `TYPE` (RCT-M01: an empty file, or bytes that are not a JPG, PNG, WebP or PDF), `TOO_LARGE` (RCT-M02) or `NAME_TOO_LONG`
 * (RCT-M03 on `file_name`); null when the file can be sent. The same order as the server's.
 */
export async function receiptFileProblem(file: { name: string; size: number; slice: (start?: number, end?: number) => { arrayBuffer: () => Promise<ArrayBuffer> } }): Promise<"TYPE" | "TOO_LARGE" | "NAME_TOO_LONG" | null> {
  if (file.size <= 0 || (await fileKind(file)) === null) return "TYPE";
  if (file.size > RECEIPT_LIMITS.maxBytes) return "TOO_LARGE";
  if ([...file.name].length > RECEIPT_LIMITS.fileName) return "NAME_TOO_LONG";
  return null;
}

/** The AI readers take images only: a PDF, by its bytes, is saved with no reading */
export const isReadableByAi = (kind: FileKind | null) => kind === "jpeg" || kind === "png" || kind === "webp";

/** Characters as the server counts them: code points */
export const characters = (text: string) => [...text].length;

/** How many decimals a number carries (1.25 → 2) */
export function decimalPlaces(value: number): number {
  const fixed = value.toFixed(10).replace(/0+$/, "");
  const point = fixed.indexOf(".");
  return point < 0 ? 0 : fixed.length - point - 1;
}

/** Whether a number fits `int` digits before the point and `dec` after it */
export const fitsDigits = (value: number, size: { int: number; dec: number }) => Number.isFinite(value) && Math.abs(value) < 10 ** size.int && decimalPlaces(value) <= size.dec;

const plainNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

/**
 * An amount for a receipt: with its currency when it has one; as a bare number when it has none yet (a receipt may be saved
 * with no currency, so none is made up); "—" when there is no amount. Never formatted by another currency's rules.
 */
export function receiptAmount(amount: number | null | undefined, currency: Currency | null | undefined, dash = "—"): string {
  if (amount === null || amount === undefined) return dash;
  return currency ? formatMoney(amount, currency) : plainNumber.format(amount);
}
