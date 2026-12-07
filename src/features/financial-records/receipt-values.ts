import type { Currency } from "@/lib/types/financial-accounts";
import type { FieldProblem, ReceiptInput, ReceiptLineInput, ReceiptWithLines } from "@/lib/types/receipts";
import { fill, receiptMessages, receiptProblems } from "./content";
import { RECEIPT_LIMITS, characters, decimalPlaces, fitsDigits } from "./rules";

// The receipt form's typed values (text, as typed), the receipt JSON they become, and the save-time checks of plan §3
// run before anything is sent. The server checks the same and is the authority: a problem it answers with is read the
// same way as one found here (`FieldProblem`). Totals are typed; nothing is added up or computed.

export type LineValues = { description: string; quantity: string; unit_price: string; amount: string };

export type ReceiptValues = {
  vendor_name: string;
  receipt_number: string;
  receipt_date: string;
  business_category_id: string;
  financial_account_id: string;
  branch_id: string;
  original_currency: Currency | "";
  original_amount: string;
  subtotal: string;
  tax_rate: string;
  tax_amount: string;
  lines: LineValues[];
};

export const emptyLine = (): LineValues => ({ description: "", quantity: "", unit_price: "", amount: "" });

export const blankValues = (branch_id = ""): ReceiptValues => ({
  vendor_name: "",
  receipt_number: "",
  receipt_date: "",
  business_category_id: "",
  financial_account_id: "",
  branch_id,
  original_currency: "",
  original_amount: "",
  subtotal: "",
  tax_rate: "",
  tax_amount: "",
  lines: [],
});

const typed = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

/** What the form starts with for a saved receipt */
export function valuesOf(receipt: ReceiptWithLines): ReceiptValues {
  return {
    vendor_name: receipt.vendor_name ?? "",
    receipt_number: receipt.receipt_number ?? "",
    receipt_date: receipt.receipt_date ?? "",
    business_category_id: receipt.business_category_id ?? "",
    financial_account_id: receipt.financial_account_id ?? "",
    branch_id: receipt.branch_id ?? "",
    original_currency: receipt.original_currency ?? "",
    original_amount: typed(receipt.original_amount),
    subtotal: typed(receipt.subtotal),
    tax_rate: typed(receipt.tax_rate),
    tax_amount: typed(receipt.tax_amount),
    lines: receipt.lines.map((line) => ({ description: line.description ?? "", quantity: typed(line.quantity), unit_price: typed(line.unit_price), amount: typed(line.amount) })),
  };
}

export const sameValues = (a: ReceiptValues, b: ReceiptValues) => JSON.stringify(a) === JSON.stringify(b);

const blankLine = (line: LineValues) => Object.values(line).every((text) => text.trim() === "");

/**
 * Nothing worth keeping: no vendor, number, date, amounts or line. A typed-in draft may be partial, but not empty
 * (the server would accept it and the list would show an empty receipt).
 */
export const isEmptyReceipt = (values: ReceiptValues) =>
  [values.vendor_name, values.receipt_number, values.receipt_date, values.original_amount, values.subtotal, values.tax_amount].every((text) => text.trim() === "") && values.lines.every(blankLine);

/**
 * The form row of each line that is sent: a blank line is not sent, so the index in a problem's path (`lines[2].quantity`,
 * as the server counts) is the position among the sent lines, not the row on the screen.
 */
export const sentRows = (values: ReceiptValues): number[] => values.lines.flatMap((line, row) => (blankLine(line) ? [] : [row]));

/** A typed number, or null when the text is not one */
export function parseTyped(text: string): number | null {
  const value = text.trim();
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim());
const numberOrNull = (text: string) => (text.trim() === "" ? null : parseTyped(text));

/** The receipt JSON of a PUT or a create: every typed field, empty ones as null. Lines left blank are not sent. */
export function inputOf(values: ReceiptValues, { branch = true }: { branch?: boolean } = {}): ReceiptInput {
  const lines: ReceiptLineInput[] = values.lines
    .filter((line) => !blankLine(line))
    .map((line) => ({ description: orNull(line.description), quantity: numberOrNull(line.quantity), unit_price: numberOrNull(line.unit_price), amount: numberOrNull(line.amount) }));
  return {
    receipt_number: orNull(values.receipt_number),
    vendor_name: orNull(values.vendor_name),
    receipt_date: orNull(values.receipt_date),
    business_category_id: orNull(values.business_category_id),
    financial_account_id: orNull(values.financial_account_id),
    ...(branch ? { branch_id: orNull(values.branch_id) } : {}),
    subtotal: numberOrNull(values.subtotal),
    tax_rate: numberOrNull(values.tax_rate),
    tax_amount: numberOrNull(values.tax_amount),
    original_amount: numberOrNull(values.original_amount),
    original_currency: values.original_currency === "" ? null : values.original_currency,
    lines,
  };
}

const isDay = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text;

/** The text of a problem: the server's own when it sent one, otherwise built from its code */
export function problemMessage(problem: FieldProblem, label?: string): string {
  if (problem.message) return problem.message;
  const code = problem.problem as keyof typeof receiptProblems;
  const template = receiptProblems[code];
  if (!template) return `${problem.field} ${problem.problem.toLowerCase().replaceAll("_", " ")}`;
  const shown = label ?? problem.field;
  const kind = /date$/.test(problem.field) ? "date" : /currency$/.test(problem.field) ? "currency" : /_id$/.test(problem.field) ? "id" : "number";
  const generic = problem.field.replace(/\[\d+\]/g, "[]");
  const max = generic === "vendor_name" ? RECEIPT_LIMITS.vendor : generic === "receipt_number" ? RECEIPT_LIMITS.receiptNumber : generic === "lines[].description" ? RECEIPT_LIMITS.description : generic === "file_name" ? RECEIPT_LIMITS.fileName : "";
  const size = generic === "lines[].quantity" ? RECEIPT_LIMITS.quantity : generic === "tax_rate" ? RECEIPT_LIMITS.taxRate : RECEIPT_LIMITS.money;
  return fill(template, { field: shown, max, kind, int: size.int, dec: size.dec });
}

const problem = (field: string, code: string): FieldProblem => {
  const found: FieldProblem = { field, problem: code };
  return { ...found, message: problemMessage(found) };
};

/**
 * The problems the typed values have at save time (plan §3 "The receipt JSON"), the first one for each field, in the
 * order the server gives them. A save for later is allowed to be incomplete: nothing here is about posting.
 */
export function saveProblems(values: ReceiptValues): FieldProblem[] {
  const out: FieldProblem[] = [];
  const add = (field: string, code: string) => {
    if (!out.some((existing) => existing.field === field)) out.push(problem(field, code));
  };
  const number = (field: string, text: string, size: { int: number; dec: number }, { nonNegative = false }: { nonNegative?: boolean } = {}) => {
    if (text.trim() === "") return;
    const value = parseTyped(text);
    if (value === null) return add(field, "INVALID");
    if (nonNegative && value < 0) return add(field, "NEGATIVE");
    if (!fitsDigits(value, size)) add(field, "TOO_MANY_DIGITS");
  };

  if (characters(values.vendor_name.trim()) > RECEIPT_LIMITS.vendor) add("vendor_name", "TOO_LONG");
  if (characters(values.receipt_number.trim()) > RECEIPT_LIMITS.receiptNumber) add("receipt_number", "TOO_LONG");
  if (values.receipt_date.trim() !== "") {
    if (!isDay(values.receipt_date.trim())) add("receipt_date", "INVALID");
    else if (values.receipt_date.trim() < RECEIPT_LIMITS.earliestDate) add("receipt_date", "TOO_EARLY");
  }
  number("subtotal", values.subtotal, RECEIPT_LIMITS.money, { nonNegative: true });
  number("tax_amount", values.tax_amount, RECEIPT_LIMITS.money, { nonNegative: true });
  if (values.tax_rate.trim() !== "") {
    const rate = parseTyped(values.tax_rate);
    if (rate === null) add("tax_rate", "INVALID");
    else if (rate < RECEIPT_LIMITS.taxRate.min || rate > RECEIPT_LIMITS.taxRate.max) add("tax_rate", "OUT_OF_RANGE");
    else if (!fitsDigits(rate, RECEIPT_LIMITS.taxRate)) add("tax_rate", "TOO_MANY_DIGITS");
  }
  number("original_amount", values.original_amount, RECEIPT_LIMITS.money);
  const total = parseTyped(values.original_amount);
  if (total !== null && values.original_currency === "KHR" && decimalPlaces(total) > 0) add("original_amount", "KHR_DECIMALS");

  const lines = values.lines.filter((line) => !blankLine(line));
  if (lines.length > RECEIPT_LIMITS.maxLines) add("lines", "TOO_MANY");
  lines.forEach((line, index) => {
    const at = `lines[${index}]`;
    if (characters(line.description.trim()) > RECEIPT_LIMITS.description) add(`${at}.description`, "TOO_LONG");
    number(`${at}.quantity`, line.quantity, RECEIPT_LIMITS.quantity, { nonNegative: true });
    number(`${at}.unit_price`, line.unit_price, RECEIPT_LIMITS.money, { nonNegative: true });
    number(`${at}.amount`, line.amount, RECEIPT_LIMITS.money);
  });
  return out;
}

// ---- Problems back on the form ------------------------------------------------------------------------------------

/** The label of each field in a message the spec gives no text for */
const FIELD_LABELS: Record<string, string> = {
  vendor_name: "Vendor",
  receipt_number: "Receipt number",
  receipt_date: "Receipt date",
  business_category_id: "Category",
  financial_account_id: "Paid from",
  branch_id: "Branch",
  original_currency: "Currency",
  original_amount: "Total",
  subtotal: "Subtotal",
  tax_rate: "Tax rate",
  tax_amount: "Tax amount",
  lines: "Line items",
};

/** The message of a field the server found missing or not positive when posting; any other problem as `problemMessage` */
export function incompleteMessage(item: FieldProblem): string {
  if (item.problem === "REQUIRED" || item.problem === "NOT_POSITIVE") return fill(receiptProblems[item.problem], { field: FIELD_LABELS[item.field] ?? item.field });
  return problemMessage(item);
}

export type FormErrors = {
  /** By the form's own key: a field's name, or `line.<row>.<description|quantity|unit_price|amount>` for a line */
  fields: Record<string, string>;
  /** Problems on something that isn't a field of the form (the file's name, the reading) */
  other: string[];
};

/**
 * The problems of an answer (or of `saveProblems`) placed on the form. A line's index in `lines[3].quantity` is its
 * position among the lines that were sent, which `sentRows` turns back into the row on the screen.
 */
export function formErrors(problems: FieldProblem[], values: ReceiptValues, message: (item: FieldProblem) => string = problemMessage): FormErrors {
  const rows = sentRows(values);
  const out: FormErrors = { fields: {}, other: [] };
  for (const item of problems) {
    const line = /^lines\[(\d+)\]\.(description|quantity|unit_price|amount)$/.exec(item.field);
    const key = line ? `line.${rows[Number(line[1])] ?? Number(line[1])}.${line[2]}` : item.field in FIELD_LABELS ? item.field : null;
    if (key === null) out.other.push(message(item));
    else if (!(key in out.fields)) out.fields[key] = message(item);
  }
  return out;
}

/** The reason of a reversal, trimmed: the spec's message for an empty one or one over 500 characters, or null when it can be sent */
export const reasonProblem = (reason: string): string | null => {
  const trimmed = reason.trim();
  if (trimmed === "") return receiptMessages.reasonEmpty;
  return characters(trimmed) > RECEIPT_LIMITS.reason ? receiptMessages.reasonTooLong : null;
};
