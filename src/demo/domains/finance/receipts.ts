import "server-only";

import { formatMoney } from "@/lib/money";
import type { ReceiptExtraction } from "@/lib/types/documents";
import { storeUpload } from "../../core/files";
import { DemoError, conflict, invalid, notFound, paginate, withMessage } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import type { DemoDb } from "../../core/store";
import { inRange, isoNow, monthKey, newId, round2, stableId } from "../../core/util";
import { type Currency, type ReceiptLineRec, type ReceiptRec, accountOf, financeState, roundIn, toUsdAmount, today } from "./state";

const rate = (db: DemoDb) => db.core.business.exchange_rate;

const problems = (status: number, code: string, message: string, list: { field: string; problem: string }[]) => new DemoError(status, code, message, list);

/** The receipt as the list answers it; a manager doesn't see the ids of a match in another branch */
function receiptRow(ctx: Ctx, r: ReceiptRec) {
  const { db } = ctx;
  const hideMatch = ctx.user.role_name === "BRANCH_MANAGER" && r.duplicate_branch_id !== null && r.duplicate_branch_id !== ctx.user.branch_id;
  return {
    receipt_id: r.receipt_id,
    receipt_code: r.receipt_code,
    business_id: db.core.business.business_id,
    branch_id: r.branch_id,
    branch_name: db.core.branches.find((b) => b.branch_id === r.branch_id)?.branch_name ?? null,
    receipt_number: r.receipt_number,
    vendor_name: r.vendor_name,
    receipt_date: r.receipt_date,
    business_category_id: r.business_category_id,
    category_name: db.core.financialCategories.find((c) => c.category_id === r.business_category_id)?.category_name ?? null,
    financial_account_id: r.financial_account_id,
    account_name: accountOf(r.financial_account_id)?.name ?? null,
    subtotal: r.subtotal,
    tax_rate: r.tax_rate,
    tax_amount: r.tax_amount,
    original_amount: r.original_amount,
    original_currency: r.original_currency,
    exchange_rate: r.exchange_rate,
    usd_equivalent: r.usd_equivalent,
    status: r.status,
    duplicate_of_transaction_id: hideMatch ? null : r.duplicate_of_transaction_id,
    duplicate_of_receipt_id: hideMatch ? null : r.duplicate_of_receipt_id,
    transaction_id: r.transaction_id,
    reversal_reason: r.reversal_reason,
    document_id: r.document?.document_id ?? null,
    created_by_user_id: r.created_by_user_id,
    created_at: r.created_at,
    updated_at: r.updated_at,
  };
}

const withLines = (ctx: Ctx, r: ReceiptRec) => ({ ...receiptRow(ctx, r), lines: r.lines.map((l) => ({ ...l })) });

function reconciliationState(r: ReceiptRec) {
  if (r.status !== "POSTED") return null;
  const account = accountOf(r.financial_account_id);
  if (account?.cash) return "NOTHING_TO_RECONCILE" as const;
  return r.reconciled ? ("MATCHED" as const) : ("WAITING" as const);
}

function receiptDetail(ctx: Ctx, r: ReceiptRec) {
  const otherBranch = r.status === "POSSIBLE_DUPLICATE" && r.duplicate_branch_id !== null && r.duplicate_branch_id !== r.branch_id;
  return {
    ...withLines(ctx, r),
    document: r.document ? { document_id: r.document.document_id, file_name: r.document.file_name, content_type: r.document.content_type, size_bytes: r.document.size_bytes } : null,
    extraction: r.extraction,
    transaction_reference: r.status === "POSTED" || r.status === "REVERSED" ? r.transaction_reference : null,
    reconciliation_state: reconciliationState(r),
    duplicate_match_scope: r.status === "POSSIBLE_DUPLICATE" ? (otherBranch ? "OTHER_BRANCH" : "SAME_SCOPE") : null,
    history: r.history,
  };
}

function findReceipt(ctx: Ctx): ReceiptRec {
  const r = financeState(ctx.db).receipts.find((x) => x.receipt_id === ctx.params.id);
  const scope = ctx.branchScope(null);
  if (!r || (scope && r.branch_id !== scope)) throw new DemoError(404, "RECEIPT_NOT_FOUND", "Receipt not found.");
  return r;
}

const isOpen = (r: ReceiptRec) => r.status === "NEEDS_REVIEW" || r.status === "POSSIBLE_DUPLICATE";

const textOf = (value: unknown, field: string, max: number, list: { field: string; problem: string }[]): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    list.push({ field, problem: "INVALID" });
    return null;
  }
  const v = value.trim();
  if (v.length > max) list.push({ field, problem: "TOO_LONG" });
  return v === "" ? null : v;
};

const numberOf = (value: unknown, field: string, list: { field: string; problem: string }[]): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) {
    list.push({ field, problem: "INVALID" });
    return null;
  }
  if (n < 0) list.push({ field, problem: "NEGATIVE" });
  return n;
};

/** Reads a create/PUT body into the receipt's editable fields (a missing field means null) */
function readInput(ctx: Ctx, input: Record<string, unknown>) {
  const list: { field: string; problem: string }[] = [];
  const currencyRaw = input.original_currency;
  let original_currency: Currency | null = null;
  if (currencyRaw === "USD" || currencyRaw === "KHR") original_currency = currencyRaw;
  else if (currencyRaw !== null && currencyRaw !== undefined) list.push({ field: "original_currency", problem: "INVALID" });
  const receipt_date = textOf(input.receipt_date, "receipt_date", 10, list);
  if (receipt_date && !/^\d{4}-\d{2}-\d{2}$/.test(receipt_date)) list.push({ field: "receipt_date", problem: "INVALID" });
  else if (receipt_date && receipt_date < "2000-01-01") list.push({ field: "receipt_date", problem: "TOO_EARLY" });
  const original_amount = numberOf(input.original_amount, "original_amount", list);
  if (original_amount !== null && original_currency === "KHR" && !Number.isInteger(original_amount)) list.push({ field: "original_amount", problem: "KHR_DECIMALS" });
  const tax_rate = numberOf(input.tax_rate, "tax_rate", list);
  if (tax_rate !== null && tax_rate > 100) list.push({ field: "tax_rate", problem: "OUT_OF_RANGE" });
  const business_category_id = textOf(input.business_category_id, "business_category_id", 64, list);
  if (business_category_id) {
    const category = ctx.db.core.financialCategories.find((c) => c.category_id === business_category_id);
    if (!category) list.push({ field: "business_category_id", problem: "NOT_FOUND" });
  }
  const financial_account_id = textOf(input.financial_account_id, "financial_account_id", 64, list);
  const scope = ctx.branchScope(null);
  let branch_id = scope ?? textOf(input.branch_id, "branch_id", 64, list);
  if (!branch_id && financial_account_id) branch_id = accountOf(financial_account_id)?.branch_id ?? null;
  if (branch_id && !ctx.db.core.branches.some((b) => b.branch_id === branch_id)) list.push({ field: "branch_id", problem: "NOT_FOUND" });
  const rawLines = input.lines;
  const lines: ReceiptLineRec[] = [];
  if (Array.isArray(rawLines)) {
    if (rawLines.length > 100) list.push({ field: "lines", problem: "TOO_MANY" });
    rawLines.slice(0, 100).forEach((raw, i) => {
      const line = (raw ?? {}) as Record<string, unknown>;
      lines.push({
        receipt_line_id: newId(),
        description: textOf(line.description, `lines[${i}].description`, 200, list),
        quantity: numberOf(line.quantity, `lines[${i}].quantity`, list),
        unit_price: numberOf(line.unit_price, `lines[${i}].unit_price`, list),
        amount: numberOf(line.amount, `lines[${i}].amount`, list),
        line_order: i + 1,
      });
    });
  }
  const fields = {
    receipt_number: textOf(input.receipt_number, "receipt_number", 50, list),
    vendor_name: textOf(input.vendor_name, "vendor_name", 100, list),
    receipt_date,
    business_category_id,
    financial_account_id,
    branch_id,
    subtotal: numberOf(input.subtotal, "subtotal", list),
    tax_rate,
    tax_amount: numberOf(input.tax_amount, "tax_amount", list),
    original_amount,
    original_currency,
    lines,
  };
  if (list.length > 0) throw problems(400, "VALIDATION_FAILED", list.length === 1 ? "Fix 1 field to save this receipt" : `Fix ${list.length} fields to save this receipt`, list);
  return fields;
}

/** A posted expense or an unposted receipt with the same vendor, total and currency within three days */
function findDuplicate(ctx: Ctx, r: ReceiptRec): ReceiptRec | null {
  if (!r.vendor_name || r.original_amount === null || !r.original_currency) return null;
  const day = r.receipt_date ? Date.parse(r.receipt_date) : null;
  return (
    financeState(ctx.db).receipts.find(
      (x) =>
        x.receipt_id !== r.receipt_id &&
        x.status !== "REVERSED" &&
        x.vendor_name?.toLowerCase() === r.vendor_name!.toLowerCase() &&
        x.original_amount === r.original_amount &&
        x.original_currency === r.original_currency &&
        (day === null || !x.receipt_date || Math.abs(Date.parse(x.receipt_date) - day) <= 3 * 86_400_000),
    ) ?? null
  );
}

function markDuplicate(ctx: Ctx, r: ReceiptRec, notDuplicateOf: Set<string>) {
  const match = findDuplicate(ctx, r);
  if (match && !notDuplicateOf.has(match.receipt_id)) {
    r.status = "POSSIBLE_DUPLICATE";
    r.duplicate_of_transaction_id = match.status === "POSTED" ? match.transaction_id : null;
    r.duplicate_of_receipt_id = match.status === "POSTED" ? null : match.receipt_id;
    r.duplicate_branch_id = match.branch_id;
  } else if (r.status === "POSSIBLE_DUPLICATE") {
    r.status = "NEEDS_REVIEW";
    r.duplicate_of_transaction_id = null;
    r.duplicate_of_receipt_id = null;
    r.duplicate_branch_id = null;
  }
}

const logEntry = (r: ReceiptRec, action: string, user: string, new_value: string | null = null, previous_value: string | null = null) => {
  r.history.unshift({ change_log_id: stableId(`receipt-log:${r.receipt_id}:${r.history.length}:${Date.now()}`), action, previous_value, new_value, change_at: isoNow(), user_id: user });
};

async function readReceiptPart(ctx: Ctx): Promise<Record<string, unknown>> {
  const part = ctx.form?.get("receipt");
  if (part === null || part === undefined) return (ctx.body ?? {}) as Record<string, unknown>;
  const raw = typeof part === "string" ? part : await part.text();
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    throw problems(400, "VALIDATION_FAILED", "The receipt part is not valid JSON.", [{ field: "receipt", problem: "INVALID" }]);
  }
}

function money(amount: number | null, currency: Currency | null) {
  return amount === null ? "" : formatMoney(amount, currency ?? "USD");
}

export function registerReceipts(r: Router) {
  r.get("/financial-records/receipts", (ctx) => {
    const { query } = ctx;
    const scope = ctx.branchScope(query.get("branchId"));
    const status = query.get("status");
    const category = query.get("businessCategoryId");
    const account = query.get("financialAccountId");
    const from = query.get("dateFrom");
    const to = query.get("dateTo");
    const needle = (query.get("search") ?? "").trim().toLowerCase();
    const rows = financeState(ctx.db)
      .receipts.filter(
        (x) =>
          (!scope || x.branch_id === scope) &&
          (!status || x.status === status.toUpperCase()) &&
          (!category || x.business_category_id === category) &&
          (!account || x.financial_account_id === account) &&
          ((!from && !to) || inRange(x.receipt_date, from, to)) &&
          (!needle ||
            [x.vendor_name, x.receipt_number, x.receipt_code, x.original_amount === null ? null : String(x.original_amount)].some((v) => (v ?? "").toLowerCase().includes(needle))),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((x) => receiptRow(ctx, x));
    return paginate(rows, query);
  });

  r.get("/financial-records/receipts/summary", (ctx) => {
    const scope = ctx.branchScope(ctx.query.get("branchId"));
    const rows = financeState(ctx.db).receipts.filter((x) => !scope || x.branch_id === scope);
    const month = monthKey(0);
    const posted = rows.filter((x) => x.status === "POSTED" && (x.receipt_date ?? "").startsWith(month));
    const dups = rows.filter((x) => x.status === "POSSIBLE_DUPLICATE");
    const usd = (x: ReceiptRec) => (x.original_amount === null ? 0 : toUsdAmount(x.original_amount, x.original_currency ?? "USD", rate(ctx.db)));
    return {
      posted_this_month: { count: posted.length, usd_total: round2(posted.reduce((s, x) => s + (x.usd_equivalent ?? usd(x)), 0)) },
      possible_duplicate: { count: dups.length, usd_total: round2(dups.reduce((s, x) => s + usd(x), 0)) },
      needs_review: { count: rows.filter((x) => x.status === "NEEDS_REVIEW").length },
      waiting_to_reconcile: { count: rows.filter((x) => reconciliationState(x) === "WAITING").length },
    };
  });

  r.get("/financial-records/receipts/:id", (ctx) => receiptDetail(ctx, findReceipt(ctx)));

  r.get("/financial-records/receipts/:id/document", (ctx) => {
    const rec = findReceipt(ctx);
    if (!rec.document) throw notFound("Document");
    return { url: rec.document.url, expires_at: new Date(Date.now() + 15 * 60_000).toISOString() };
  });

  r.post("/financial-records/receipts", async (ctx) => {
    const input = await readReceiptPart(ctx);
    const fields = readInput(ctx, input);
    const state = financeState(ctx.db);
    const file = ctx.form?.get("file");
    const now = isoNow();
    state.seq.receipt += 1;
    const rec: ReceiptRec = {
      receipt_id: newId(),
      receipt_code: `RCP-${new Date().getUTCFullYear()}-${String(state.seq.receipt).padStart(4, "0")}`,
      ...fields,
      exchange_rate: null,
      usd_equivalent: null,
      status: "NEEDS_REVIEW",
      duplicate_of_transaction_id: null,
      duplicate_of_receipt_id: null,
      duplicate_branch_id: null,
      transaction_id: null,
      transaction_reference: null,
      reconciled: false,
      reversal_reason: null,
      document: null,
      extraction: input.extraction && typeof input.extraction === "object" && !Array.isArray(input.extraction) ? (input.extraction as ReceiptExtraction) : null,
      history: [],
      created_by_user_id: ctx.user.user_id,
      created_at: now,
      updated_at: now,
    };
    if (file instanceof Blob) {
      if (file.size > 10 * 1024 * 1024) throw new DemoError(413, "FILE_TOO_LARGE", "The file is larger than 10 MB.");
      const stored = await storeUpload(ctx.db, file);
      rec.document = { document_id: newId(), file_name: stored.name, content_type: stored.type, size_bytes: stored.size, url: stored.url };
    }
    markDuplicate(ctx, rec, new Set());
    logEntry(rec, "CREATED", ctx.user.user_id);
    state.receipts.push(rec);
    return withMessage(withLines(ctx, rec), "Receipt saved");
  });

  r.put("/financial-records/receipts/:id", (ctx) => {
    const rec = findReceipt(ctx);
    if (!isOpen(rec)) throw conflict("RECEIPT_NOT_EDITABLE", `This receipt is ${rec.status === "POSTED" ? "Posted" : "Reversed"} and can't be changed.`);
    const fields = readInput(ctx, (ctx.body ?? {}) as Record<string, unknown>);
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (key === "lines") continue;
      const old = (rec as Record<string, unknown>)[key];
      if (old !== value) {
        before[key] = old;
        after[key] = value;
      }
    }
    const previousStatus = rec.status;
    Object.assign(rec, fields);
    // A receipt the owner said is not a duplicate stays that way unless the match changes
    const cleared = new Set<string>(rec.history.some((h) => h.action === "NOT_DUPLICATE") ? financeState(ctx.db).receipts.map((x) => x.receipt_id) : []);
    markDuplicate(ctx, rec, cleared);
    if (rec.status !== previousStatus) {
      before.status = previousStatus;
      after.status = rec.status;
    }
    rec.updated_at = isoNow();
    logEntry(rec, "UPDATED", ctx.user.user_id, JSON.stringify(after), JSON.stringify(before));
    return withMessage(withLines(ctx, rec), "Receipt saved");
  });

  r.post("/financial-records/receipts/:id/post", (ctx) => {
    const rec = findReceipt(ctx);
    if (!isOpen(rec)) throw conflict("RECEIPT_NOT_EDITABLE", `This receipt is ${rec.status === "POSTED" ? "Posted" : "Reversed"} and can't be changed.`);
    if (rec.status === "POSSIBLE_DUPLICATE") throw conflict("POSSIBLE_DUPLICATE", "This receipt looks like an expense that is already saved. Compare them, then choose what to do so nothing is counted twice.");
    const missing: { field: string; problem: string }[] = [];
    if (!rec.vendor_name) missing.push({ field: "vendor_name", problem: "REQUIRED" });
    if (!rec.receipt_date) missing.push({ field: "receipt_date", problem: "REQUIRED" });
    if (!rec.business_category_id) missing.push({ field: "business_category_id", problem: "REQUIRED" });
    if (!rec.financial_account_id) missing.push({ field: "financial_account_id", problem: "REQUIRED" });
    if (!rec.branch_id) missing.push({ field: "branch_id", problem: "REQUIRED" });
    if (!rec.original_currency) missing.push({ field: "original_currency", problem: "REQUIRED" });
    if (rec.original_amount === null) missing.push({ field: "original_amount", problem: "REQUIRED" });
    else if (rec.original_amount <= 0) missing.push({ field: "original_amount", problem: "NOT_POSITIVE" });
    if (missing.length > 0) throw problems(422, "RECEIPT_INCOMPLETE", missing.length === 1 ? "Fix 1 field to save this receipt" : `Fix ${missing.length} fields to save this receipt`, missing);
    if (rec.receipt_date! > today()) throw problems(400, "VALIDATION_FAILED", "Receipt date can't be in the future.", [{ field: "receipt_date", problem: "INVALID" }]);
    const category = ctx.db.core.financialCategories.find((c) => c.category_id === rec.business_category_id);
    if (category && category.category_type !== "EXPENSE" && category.category_name !== "Uncategorised") {
      throw new DemoError(400, "CATEGORY_TYPE_MISMATCH", `'${category.category_name}' is not an EXPENSE category`);
    }
    const state = financeState(ctx.db);
    state.seq.transaction += 1;
    rec.status = "POSTED";
    rec.exchange_rate = rate(ctx.db);
    rec.usd_equivalent = toUsdAmount(roundIn(rec.original_amount!, rec.original_currency!), rec.original_currency!, rec.exchange_rate);
    rec.transaction_id = newId();
    rec.transaction_reference = `TXN-${new Date().getUTCFullYear()}-${state.seq.transaction}`;
    rec.updated_at = isoNow();
    logEntry(rec, "POSTED", ctx.user.user_id, "POSTED", "NEEDS_REVIEW");
    return withMessage(withLines(ctx, rec), `${rec.receipt_code} is posted as ${rec.transaction_reference}.`);
  });

  r.post("/financial-records/receipts/:id/not-duplicate", (ctx) => {
    const rec = findReceipt(ctx);
    if (rec.status !== "POSSIBLE_DUPLICATE") throw conflict("NOT_A_DUPLICATE", "This receipt isn't marked as a possible duplicate.");
    rec.status = "NEEDS_REVIEW";
    rec.duplicate_of_transaction_id = null;
    rec.duplicate_of_receipt_id = null;
    rec.duplicate_branch_id = null;
    rec.updated_at = isoNow();
    logEntry(rec, "NOT_DUPLICATE", ctx.user.user_id);
    return withMessage(withLines(ctx, rec), "Marked as not a duplicate");
  });

  r.delete("/financial-records/receipts/:id", (ctx) => {
    const rec = findReceipt(ctx);
    if (!isOpen(rec)) throw conflict("RECEIPT_NOT_EDITABLE", `This receipt is ${rec.status === "POSTED" ? "Posted" : "Reversed"} and can't be changed.`);
    const state = financeState(ctx.db);
    state.receipts = state.receipts.filter((x) => x.receipt_id !== rec.receipt_id);
    const message = rec.vendor_name ? `${rec.receipt_code} from ${rec.vendor_name} was removed. Nothing was counted.` : `${rec.receipt_code} was removed. Nothing was counted.`;
    return withMessage(null, message);
  });

  r.post("/financial-records/receipts/:id/reverse", (ctx) => {
    const rec = findReceipt(ctx);
    if (rec.status === "REVERSED") throw conflict("ALREADY_REVERSED", "This transaction is already reversed");
    if (rec.status !== "POSTED") throw conflict("NOT_POSTED", "Only a posted receipt can be reversed.");
    const reason = typeof ctx.body?.reason === "string" ? ctx.body.reason.trim() : "";
    if (!reason) throw invalid("Enter a reason for reversing.", { reason: "REQUIRED" });
    if (reason.length > 500) throw invalid("The reason is at most 500 characters.", { reason: "TOO_LONG" });
    if (reconciliationState(rec) === "MATCHED") throw conflict("TRANSACTION_MATCHED", "This expense is matched to a statement line. Unmatch it first.");
    rec.status = "REVERSED";
    rec.reversal_reason = reason;
    rec.updated_at = isoNow();
    logEntry(rec, "REVERSED", ctx.user.user_id, reason, "POSTED");
    const account = accountOf(rec.financial_account_id)?.name ?? "the account";
    return withMessage(withLines(ctx, rec), `${rec.receipt_code} is now Reversed. ${money(rec.original_amount, rec.original_currency)} went back to ${account}.`);
  });
}
