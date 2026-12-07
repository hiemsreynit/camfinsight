import type { Currency } from "@/lib/types/financial-accounts";
import type { ReceiptDocument, ReceiptExtraction } from "@/lib/types/documents";
import type {
  DuplicateMatchScope,
  FieldProblem,
  Receipt,
  ReceiptDetail,
  ReceiptHistoryEntry,
  ReceiptLine,
  ReceiptPage,
  ReceiptStatus,
  ReceiptSummary,
  ReceiptWithLines,
  ReconciliationState,
} from "@/lib/types/receipts";

// The receipt endpoints' answers (plan §3) read into the types the screens use. Pure functions, no server-only import,
// so the contract tests can run them on JSON fixtures. A missing identity, status or audit field throws: a half-read
// receipt is never shown. Money is JSON numbers; a field that isn't set is null.

const STATUSES: readonly ReceiptStatus[] = ["NEEDS_REVIEW", "POSSIBLE_DUPLICATE", "POSTED", "REVERSED"];
const SCOPES: readonly DuplicateMatchScope[] = ["SAME_SCOPE", "OTHER_BRANCH"];
const RECONCILIATION: readonly ReconciliationState[] = ["NOTHING_TO_RECONCILE", "WAITING", "MATCHED"];

const record = (raw: unknown, what: string): Record<string, unknown> => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(`The receipts API returned an invalid ${what}.`);
  return raw as Record<string, unknown>;
};

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

const required = (value: unknown, field: string): string => {
  if (typeof value !== "string" || value === "") throw new Error(`The receipts API response is missing ${field}.`);
  return value;
};

/** A JSON number (or a numeric string) as a number; null when absent */
const money = (value: unknown, field: string): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) throw new Error(`The receipts API response has an invalid ${field}.`);
  return n;
};

const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | null => (typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : null);

export function normalizeReceiptLine(raw: unknown, index = 0): ReceiptLine {
  const line = record(raw, "line");
  const order = money(line.line_order, "line_order");
  return {
    receipt_line_id: text(line.receipt_line_id) ?? `line-${index + 1}`,
    description: text(line.description),
    quantity: money(line.quantity, "quantity"),
    unit_price: money(line.unit_price, "unit_price"),
    amount: money(line.amount, "amount"),
    line_order: order ?? index + 1,
  };
}

/** A receipt as the list answers it, or the object inside a create, PUT, post, not-duplicate or reverse answer */
export function normalizeReceipt(raw: unknown): Receipt {
  const item = record(raw, "receipt");
  const status = oneOf(item.status, STATUSES);
  if (!status) throw new Error("The receipts API response has an unsupported status.");
  const currency = item.original_currency;
  if (currency !== null && currency !== undefined && currency !== "USD" && currency !== "KHR") throw new Error("The receipts API response has an unsupported currency.");
  return {
    receipt_id: required(item.receipt_id, "receipt_id"),
    receipt_code: required(item.receipt_code, "receipt_code"),
    business_id: required(item.business_id, "business_id"),
    branch_id: text(item.branch_id),
    branch_name: text(item.branch_name),
    receipt_number: text(item.receipt_number),
    vendor_name: text(item.vendor_name),
    receipt_date: text(item.receipt_date),
    business_category_id: text(item.business_category_id),
    category_name: text(item.category_name),
    financial_account_id: text(item.financial_account_id),
    account_name: text(item.account_name),
    subtotal: money(item.subtotal, "subtotal"),
    tax_rate: money(item.tax_rate, "tax_rate"),
    tax_amount: money(item.tax_amount, "tax_amount"),
    original_amount: money(item.original_amount, "original_amount"),
    original_currency: (currency ?? null) as Currency | null,
    exchange_rate: money(item.exchange_rate, "exchange_rate"),
    usd_equivalent: money(item.usd_equivalent, "usd_equivalent"),
    status,
    duplicate_of_transaction_id: text(item.duplicate_of_transaction_id),
    duplicate_of_receipt_id: text(item.duplicate_of_receipt_id),
    transaction_id: text(item.transaction_id),
    reversal_reason: text(item.reversal_reason),
    document_id: text(item.document_id),
    created_by_user_id: required(item.created_by_user_id, "created_by_user_id"),
    created_at: required(item.created_at, "created_at"),
    updated_at: required(item.updated_at, "updated_at"),
  };
}

const linesOf = (raw: unknown): ReceiptLine[] => {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error("The receipts API response has invalid lines.");
  return raw.map((line, index) => normalizeReceiptLine(line, index)).sort((a, b) => a.line_order - b.line_order);
};

export function normalizeReceiptWithLines(raw: unknown): ReceiptWithLines {
  return { ...normalizeReceipt(raw), lines: linesOf(record(raw, "receipt").lines) };
}

function normalizeDocument(raw: unknown): ReceiptDocument | null {
  if (raw === null || raw === undefined) return null;
  const doc = record(raw, "document");
  return {
    document_id: required(doc.document_id, "document_id"),
    file_name: required(doc.file_name, "file_name"),
    content_type: text(doc.content_type) ?? "",
    size_bytes: money(doc.size_bytes, "size_bytes") ?? 0,
  };
}

function normalizeHistory(raw: unknown): ReceiptHistoryEntry[] {
  if (raw === null || raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error("The receipts API response has an invalid history.");
  return raw.map((row, index) => {
    const entry = record(row, "history entry");
    return {
      change_log_id: text(entry.change_log_id) ?? `history-${index}`,
      // An action this screen doesn't know is kept as sent
      action: required(entry.action, "action"),
      previous_value: text(entry.previous_value),
      new_value: text(entry.new_value),
      change_at: required(entry.change_at, "change_at"),
      user_id: text(entry.user_id),
    };
  });
}

/** `GET /receipts/{id}` */
export function normalizeReceiptDetail(raw: unknown): ReceiptDetail {
  const item = record(raw, "receipt");
  const extraction = item.extraction;
  if (extraction !== null && extraction !== undefined && (typeof extraction !== "object" || Array.isArray(extraction))) throw new Error("The receipts API response has an invalid extraction.");
  return {
    ...normalizeReceiptWithLines(raw),
    document: normalizeDocument(item.document),
    extraction: (extraction ?? null) as ReceiptExtraction | null,
    transaction_reference: text(item.transaction_reference),
    reconciliation_state: oneOf(item.reconciliation_state, RECONCILIATION),
    duplicate_match_scope: oneOf(item.duplicate_match_scope, SCOPES),
    history: normalizeHistory(item.history),
  };
}

/** `GET /receipts`: `{ items, page, size, total_elements, total_pages }` */
export function normalizeReceiptPage(raw: unknown): ReceiptPage {
  const page = record(raw, "list");
  if (!Array.isArray(page.items)) throw new Error("The receipts API response did not contain a list.");
  const items = page.items.map(normalizeReceipt);
  return {
    items,
    page: money(page.page, "page") ?? 0,
    size: money(page.size, "size") ?? items.length,
    total_elements: money(page.total_elements, "total_elements") ?? items.length,
    total_pages: money(page.total_pages, "total_pages") ?? 1,
  };
}

/** `GET /receipts/summary` */
export function normalizeReceiptSummary(raw: unknown): ReceiptSummary {
  const summary = record(raw, "summary");
  const card = (name: string) => record(summary[name], name);
  const count = (value: unknown, field: string) => {
    const n = money(value, field);
    if (n === null) throw new Error(`The receipts API response is missing ${field}.`);
    return n;
  };
  const posted = card("posted_this_month");
  const duplicate = card("possible_duplicate");
  return {
    posted_this_month: { count: count(posted.count, "posted_this_month.count"), usd_total: money(posted.usd_total, "usd_total") ?? 0 },
    // A null total stays null: the rate wasn't available, so the card shows "—" and not 0
    possible_duplicate: { count: count(duplicate.count, "possible_duplicate.count"), usd_total: money(duplicate.usd_total, "possible_duplicate.usd_total") },
    needs_review: { count: count(card("needs_review").count, "needs_review.count") },
    waiting_to_reconcile: { count: count(card("waiting_to_reconcile").count, "waiting_to_reconcile.count") },
  };
}

/** `GET /receipts/{id}/document`: a pre-signed link valid 15 minutes */
export function normalizeDocumentLink(raw: unknown): { url: string; expires_at: string | null } {
  const link = record(raw, "document link");
  return { url: required(link.url, "url"), expires_at: text(link.expires_at) };
}

/** The `data` of a `VALIDATION_FAILED` or `RECEIPT_INCOMPLETE` answer; anything else gives no problems */
export function readProblems(data: unknown): FieldProblem[] {
  if (!Array.isArray(data)) return [];
  const out: FieldProblem[] = [];
  for (const row of data) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    if (typeof item.field !== "string" || typeof item.problem !== "string") continue;
    out.push({ field: item.field, problem: item.problem, ...(typeof item.message === "string" ? { message: item.message } : {}) });
  }
  return out;
}
