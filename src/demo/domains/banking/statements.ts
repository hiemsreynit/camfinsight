import "server-only";

import { storeUpload } from "../../core/files";
import { conflict, invalid, notFound, paginate } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { FIN_CATEGORY } from "../../seed/core";
import { type BankingState, type StatementLine, accountInScope, bankingState, findCategory, roundFor } from "./state";
import {
  assertLineOpen,
  findAccount,
  findImport,
  findLine,
  findTx,
  importView,
  lineView,
  linesOfImport,
  recordTransaction,
} from "./views";

/** Imported bank statements and the work on their lines (`/bank-statements/imports`, `/bank-statements/lines`). */

function importInScope(ctx: Ctx, importId: string) {
  const state = bankingState(ctx.db);
  const imp = findImport(state, importId);
  const account = findAccount(state, imp.financial_account_id);
  if (!accountInScope(ctx, account)) throw notFound("Statement");
  return { state, imp, account };
}

function lineInScope(ctx: Ctx) {
  const state = bankingState(ctx.db);
  const line = findLine(state, ctx.params.id);
  const account = findAccount(state, line.financial_account_id);
  if (!accountInScope(ctx, account)) throw notFound("Statement line");
  return { state, line, account };
}

const respond = (state: BankingState, line: StatementLine) => {
  const account = state.accounts.find((a) => a.financial_account_id === line.financial_account_id);
  return lineView(line, account?.branch_id ?? null);
};

/** A category for a new record of a line: the one asked for, else the line's own, else Uncategorised */
function categoryFor(ctx: Ctx, line: StatementLine, requested: unknown): string {
  const id = typeof requested === "string" && requested ? requested : line.business_category_id;
  if (!id) return FIN_CATEGORY.uncategorised;
  const category = findCategory(ctx.db, id);
  if (!category) throw invalid("Choose a category.", { business_category_id: "REQUIRED" });
  if (!category.is_active) throw invalid("This category is turned off.", { business_category_id: "INACTIVE" });
  return category.category_id;
}

/** Books a line as a new record of its account and matches the line to it */
function bookLine(ctx: Ctx, state: BankingState, line: StatementLine, categoryId: string, branchId: unknown) {
  const account = findAccount(state, line.financial_account_id);
  const branch = account.branch_id ?? (typeof branchId === "string" && branchId ? branchId : null);
  const tx = recordTransaction(state, {
    financial_account_id: account.financial_account_id,
    transaction_type: line.amount < 0 ? "EXPENSE" : "INCOME",
    amount: Math.abs(line.amount),
    transaction_date: line.transaction_date,
    description: line.description,
    reference_number: line.reference_number,
    business_category_id: categoryId,
    branch_id: branch,
    source: "BANK_IMPORT",
    created_by_user_id: ctx.user.user_id,
    created_from_line_id: line.bank_transaction_id,
  });
  line.reconciliation_status = "MATCHED";
  line.matched_transaction_id = tx.transaction_id;
  line.is_exception = false;
  line.exception_note = null;
  return tx;
}

function matchTo(state: BankingState, line: StatementLine, transactionId: string) {
  const tx = findTx(state, transactionId);
  if (tx.status === "REVERSED") throw conflict("STALE_RECORD", "That record was reversed.");
  if (tx.financial_account_id !== line.financial_account_id) throw invalid("Pick a record of the same account.", { transaction_id: "OTHER_ACCOUNT" });
  const holder = state.lines.find((l) => l !== line && l.matched_transaction_id === tx.transaction_id && l.reconciliation_status === "MATCHED");
  if (holder) throw conflict("RECORD_ALREADY_MATCHED", "Another statement line already holds this record.");
  if (tx.status === "DRAFT") tx.status = "POSTED";
  const expected = tx.transaction_type === "EXPENSE" ? -tx.original_amount : tx.original_amount;
  line.matched_transaction_id = tx.transaction_id;
  line.reconciliation_status = Math.abs(expected - line.amount) < 0.005 ? "MATCHED" : "DISCREPANCY";
  if (line.suggested_transaction_id === tx.transaction_id) line.suggestion_status = "ACCEPTED";
  return tx;
}

export function registerStatements(r: Router) {
  r.get("/bank-statements/imports", (ctx) => {
    const state = bankingState(ctx.db);
    const accountId = ctx.query.get("financialAccountId");
    const rows = state.imports
      .filter((imp) => {
        const account = state.accounts.find((a) => a.financial_account_id === imp.financial_account_id);
        return account && accountInScope(ctx, account) && (!accountId || imp.financial_account_id === accountId);
      })
      .sort((a, b) => b.period_start.localeCompare(a.period_start) || b.received_at.localeCompare(a.received_at));
    const page = paginate(rows, ctx.query);
    return { ...page, items: page.items.map((imp) => importView(state, imp)) };
  });

  r.get("/bank-statements/imports/:id/lines", (ctx) => {
    const { state, imp, account } = importInScope(ctx, ctx.params.id);
    const page = paginate(linesOfImport(state, imp.import_job_id), ctx.query, { defaultSize: 50 });
    return { ...page, items: page.items.map((l) => lineView(l, account.branch_id)) };
  });

  r.post("/bank-statements/imports/:id/post", (ctx) => {
    const { state, imp } = importInScope(ctx, ctx.params.id);
    const rejected = new Set<string>(Array.isArray(ctx.body?.rejected_line_ids) ? ctx.body.rejected_line_ids.map(String) : []);
    const result = { posted_count: 0, matched_count: 0, excluded_count: 0, rejected_count: 0 };
    for (const line of linesOfImport(state, imp.import_job_id)) {
      if (line.is_excluded) {
        result.excluded_count++;
        continue;
      }
      if (line.reconciliation_status !== "UNMATCHED" || line.is_exception) continue;
      if (rejected.has(line.bank_transaction_id)) {
        result.rejected_count++;
        continue;
      }
      assertLineOpen(state, line);
      const suggested = line.suggestion_status === "PENDING" && line.suggested_transaction_id ? state.transactions.find((t) => t.transaction_id === line.suggested_transaction_id && t.status !== "REVERSED") : undefined;
      if (suggested && !state.lines.some((l) => l !== line && l.matched_transaction_id === suggested.transaction_id && l.reconciliation_status === "MATCHED")) {
        matchTo(state, line, suggested.transaction_id);
        result.matched_count++;
      } else {
        bookLine(ctx, state, line, categoryFor(ctx, line, null), ctx.body?.branch_id);
        result.posted_count++;
      }
    }
    return result;
  });

  r.post("/bank-statements/imports/:id/file", async (ctx) => {
    const { imp } = importInScope(ctx, ctx.params.id);
    const file = ctx.form?.get("file");
    if (!file || typeof file === "string") throw invalid("Choose a statement file.", { file: "REQUIRED" });
    const stored = await storeUpload(ctx.db, file);
    imp.file = { file_name: stored.name, url: stored.url };
    return { file_name: stored.name };
  });

  r.get("/bank-statements/imports/:id/file", (ctx) => {
    const { imp } = importInScope(ctx, ctx.params.id);
    if (!imp.file) throw notFound("Statement file");
    return imp.file;
  });

  // ---- One line ----

  r.post("/bank-statements/lines/:id/post", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    if (line.reconciliation_status === "MATCHED") throw conflict("STALE_RECORD", "This line already has a record.");
    if (ctx.body?.create_new === false) {
      // Categorise the suggested record and match the line to it
      if (!line.suggested_transaction_id) throw conflict("STALE_RECORD", "This line has no suggested record.");
      const tx = matchTo(state, line, line.suggested_transaction_id);
      if (ctx.body?.business_category_id) {
        tx.business_category_id = categoryFor(ctx, line, ctx.body.business_category_id);
        tx.category_source = "MANUAL";
      }
    } else {
      bookLine(ctx, state, line, categoryFor(ctx, line, ctx.body?.business_category_id), ctx.body?.branch_id);
    }
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/match", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    const id = String(ctx.body?.transaction_id ?? "");
    if (!id) throw invalid("Choose a record.", { transaction_id: "REQUIRED" });
    matchTo(state, line, id);
    line.is_exception = false;
    line.exception_note = null;
    return respond(state, line);
  });

  r.put("/bank-statements/lines/:id/category", (ctx) => {
    const { state, line } = lineInScope(ctx);
    const id = ctx.body?.business_category_id;
    if (id === null || id === undefined || id === "") line.business_category_id = null;
    else {
      const category = findCategory(ctx.db, String(id));
      if (!category) throw invalid("Choose a category.", { business_category_id: "REQUIRED" });
      if (!category.is_active) throw invalid("This category is turned off.", { business_category_id: "INACTIVE" });
      line.business_category_id = category.category_id;
    }
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/unmatch", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    const tx = line.matched_transaction_id ? state.transactions.find((t) => t.transaction_id === line.matched_transaction_id) : undefined;
    if (tx && tx.created_from_line_id === line.bank_transaction_id) {
      // The record only existed because of this line: drop it, keep its category on the line for next time
      line.business_category_id = tx.business_category_id === FIN_CATEGORY.uncategorised ? null : tx.business_category_id;
      state.transactions = state.transactions.filter((t) => t !== tx);
    }
    line.matched_transaction_id = null;
    line.reconciliation_status = "UNMATCHED";
    if (line.suggestion_status === "ACCEPTED") line.suggestion_status = "PENDING";
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/reject-suggestion", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    if (line.suggestion_status === "PENDING") line.suggestion_status = "REJECTED";
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/link-bill", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    const billId = String(ctx.body?.bill_id ?? "");
    if (!billId) throw invalid("Choose a bill.", { bill_id: "REQUIRED" });
    if (line.amount >= 0) throw invalid("Only money going out can pay a bill.", { bill_id: "NOT_AN_EXPENSE" });
    // The bill itself lives in the finance domain; here the payment is booked and the line matched to it
    const account = findAccount(state, line.financial_account_id);
    const tx = recordTransaction(state, {
      financial_account_id: account.financial_account_id,
      transaction_type: "EXPENSE",
      amount: Math.abs(line.amount),
      transaction_date: line.transaction_date,
      description: `Bill payment – ${line.description}`,
      reference_number: line.reference_number,
      business_category_id: line.business_category_id ?? FIN_CATEGORY.inventory,
      source: "PAYMENT",
      created_by_user_id: ctx.user.user_id,
      created_from_line_id: line.bank_transaction_id,
    });
    line.matched_transaction_id = tx.transaction_id;
    line.reconciliation_status = "MATCHED";
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/exclude", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    if (line.reconciliation_status === "MATCHED") throw conflict("STALE_RECORD", "Unmatch the line before excluding it.");
    line.is_excluded = true;
    return respond(state, line);
  });

  r.delete("/bank-statements/lines/:id/exclude", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    line.is_excluded = false;
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/exception", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    const note = String(ctx.body?.exception_note ?? "").trim();
    if (!note) throw invalid("Add a note about what is wrong.", { exception_note: "REQUIRED" });
    if (note.length > 500) throw invalid("Keep the note under 500 characters.", { exception_note: "TOO_LONG" });
    line.is_exception = true;
    line.exception_note = note;
    return respond(state, line);
  });

  r.delete("/bank-statements/lines/:id/exception", (ctx) => {
    const { state, line } = lineInScope(ctx);
    assertLineOpen(state, line);
    line.is_exception = false;
    line.exception_note = null;
    if (line.reconciliation_status === "DISCREPANCY") line.reconciliation_status = line.matched_transaction_id ? "MATCHED" : "UNMATCHED";
    return respond(state, line);
  });

  r.post("/bank-statements/lines/:id/adjust", (ctx) => {
    const { state, line, account } = lineInScope(ctx);
    assertLineOpen(state, line);
    const categoryId = String(ctx.body?.business_category_id ?? "");
    const category = findCategory(ctx.db, categoryId);
    if (!category || category.is_system) throw invalid("Choose a category.", { business_category_id: "REQUIRED" });
    const branch = account.branch_id ?? (ctx.body?.branch_id ? String(ctx.body.branch_id) : null);
    if (!branch) throw invalid("Choose the branch this belongs to.", { branch_id: "REQUIRED" });
    const matched = line.matched_transaction_id ? state.transactions.find((t) => t.transaction_id === line.matched_transaction_id) : undefined;
    if (!matched) {
      bookLine(ctx, state, line, category.category_id, branch);
      return respond(state, line);
    }
    // Book the difference between the statement and the matched record as a correction
    const booked = matched.transaction_type === "EXPENSE" ? -matched.original_amount : matched.original_amount;
    const gap = roundFor(account.currency, line.amount - booked);
    if (gap !== 0) {
      recordTransaction(state, {
        financial_account_id: account.financial_account_id,
        transaction_type: gap < 0 ? "EXPENSE" : "INCOME",
        amount: Math.abs(gap),
        transaction_date: line.transaction_date,
        description: `Correction – ${line.description}`,
        reference_number: line.reference_number,
        business_category_id: category.category_id,
        branch_id: branch,
        source: "BANK_IMPORT",
        created_by_user_id: ctx.user.user_id,
      });
    }
    line.reconciliation_status = "MATCHED";
    line.is_exception = false;
    line.exception_note = null;
    return respond(state, line);
  });
}
