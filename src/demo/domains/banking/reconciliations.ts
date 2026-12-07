import "server-only";

import { conflict, forbidden, invalid, notFound, paginate } from "../../core/http";
import type { Ctx, Router } from "../../core/router";
import { isoNow, monthBounds, newId } from "../../core/util";
import { type ReconStatus, type Reconciliation, accountInScope, bankingState, bookBalance, roundFor } from "./state";
import { findAccount, findImport, findRecon, linesOfImport, reconDetail, reconOfImport, reconView } from "./views";

/** Month-end bank reconciliations (`/financial-records/reconciliations`): prepare, submit, sign off, return, reopen. */

function reconInScope(ctx: Ctx) {
  const state = bankingState(ctx.db);
  const rec = findRecon(state, ctx.params.id);
  const account = findAccount(state, rec.financial_account_id);
  if (!accountInScope(ctx, account)) throw notFound("Reconciliation");
  return { state, rec, account };
}

const ownerOnly = (ctx: Ctx) => {
  if (ctx.user.role_name !== "BUSINESS_OWNER") throw forbidden("Only the business owner can sign off or return a reconciliation.");
};

const stale = (status: ReconStatus) => conflict("STALE_RECORD", `This reconciliation is ${status.toLowerCase().replace("_", " ")} and can't do that now.`);

function number(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) throw invalid("Enter a valid amount.", { [field]: "INVALID" });
  return n;
}

export function registerReconciliations(r: Router) {
  r.get("/financial-records/reconciliations", (ctx) => {
    const state = bankingState(ctx.db);
    const accountId = ctx.query.get("financialAccountId");
    const status = ctx.query.get("status");
    const rows = state.reconciliations
      .filter((rec) => {
        const account = state.accounts.find((a) => a.financial_account_id === rec.financial_account_id);
        if (!account || !accountInScope(ctx, account)) return false;
        if (accountId && rec.financial_account_id !== accountId) return false;
        return !status || rec.status === status || (status === "DRAFT" && rec.status === "IN_PROGRESS");
      })
      .sort((a, b) => b.period_start.localeCompare(a.period_start) || a.financial_account_id.localeCompare(b.financial_account_id));
    const page = paginate(rows, ctx.query);
    return { ...page, items: page.items.map((rec) => reconView(state, rec)) };
  });

  r.post("/financial-records/reconciliations", (ctx) => {
    const state = bankingState(ctx.db);
    const body = (ctx.body ?? {}) as Record<string, unknown>;
    const importId = body.import_job_id ? String(body.import_job_id) : null;
    const imp = importId ? findImport(state, importId) : null;
    const accountId = imp?.financial_account_id ?? String(body.financial_account_id ?? "");
    if (!accountId) throw invalid("Choose an account.", { financial_account_id: "REQUIRED" });
    const account = findAccount(state, accountId);
    if (!accountInScope(ctx, account)) throw notFound("Account");
    const start = imp?.period_start ?? (body.period_start ? String(body.period_start).slice(0, 10) : "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) throw invalid("Choose the month to reconcile.", { period_start: "REQUIRED" });
    const end = imp?.period_end ?? (body.period_end ? String(body.period_end).slice(0, 10) : monthBounds(start.slice(0, 7)).to);

    const existing = imp
      ? reconOfImport(state, imp.import_job_id)
      : state.reconciliations.find((rec) => rec.financial_account_id === accountId && rec.period_start.slice(0, 7) === start.slice(0, 7));
    if (existing) {
      if (existing.status === "SUBMITTED" || existing.status === "SIGNED_OFF") {
        throw conflict("RECONCILIATION_EXISTS", "This month is already reconciled for this account.");
      }
      return reconDetail(state, existing);
    }

    // The statement's balances: what was asked, else the import's own, else the books' (nothing to explain yet)
    const lines = imp ? linesOfImport(state, imp.import_job_id) : [];
    const lastBalance = [...lines].reverse().find((l) => l.balance !== null)?.balance ?? null;
    const closing = number(body.statement_closing_balance, "statement_closing_balance") ?? lastBalance ?? bookBalance(state, account, end);
    const opening = number(body.statement_opening_balance, "statement_opening_balance") ?? roundFor(account.currency, closing - lines.reduce((s, l) => s + l.amount, 0));
    const rec: Reconciliation = {
      reconciliation_id: newId(),
      financial_account_id: accountId,
      import_job_id: imp?.import_job_id ?? null,
      period_start: start,
      period_end: end,
      statement_opening_balance: roundFor(account.currency, opening),
      statement_closing_balance: roundFor(account.currency, closing),
      status: "IN_PROGRESS",
      review_note: null,
      reopen_reason: null,
      prepared_by_user_id: ctx.user.user_id,
      signed_off_by_user_id: null,
      submitted_at: null,
      signed_off_at: null,
      created_at: isoNow(),
    };
    state.reconciliations.push(rec);
    return reconDetail(state, rec);
  });

  r.get("/financial-records/reconciliations/:id", (ctx) => {
    const { state, rec } = reconInScope(ctx);
    return reconDetail(state, rec);
  });

  r.put("/financial-records/reconciliations/:id", (ctx) => {
    const { state, rec, account } = reconInScope(ctx);
    if (rec.status !== "IN_PROGRESS" && rec.status !== "RETURNED") throw stale(rec.status);
    const opening = number(ctx.body?.statement_opening_balance, "statement_opening_balance");
    const closing = number(ctx.body?.statement_closing_balance, "statement_closing_balance");
    if (opening !== undefined) rec.statement_opening_balance = roundFor(account.currency, opening);
    if (closing !== undefined) rec.statement_closing_balance = roundFor(account.currency, closing);
    return reconDetail(state, rec);
  });

  r.post("/financial-records/reconciliations/:id/submit", (ctx) => {
    const { state, rec } = reconInScope(ctx);
    if (rec.status !== "IN_PROGRESS" && rec.status !== "RETURNED") throw stale(rec.status);
    rec.status = "SUBMITTED";
    rec.submitted_at = isoNow();
    rec.prepared_by_user_id = ctx.user.user_id;
    return reconDetail(state, rec);
  });

  r.post("/financial-records/reconciliations/:id/sign-off", (ctx) => {
    ownerOnly(ctx);
    const { state, rec } = reconInScope(ctx);
    if (rec.status !== "SUBMITTED") throw stale(rec.status);
    rec.status = "SIGNED_OFF";
    rec.signed_off_at = isoNow();
    rec.signed_off_by_user_id = ctx.user.user_id;
    rec.review_note = null;
    return reconDetail(state, rec);
  });

  r.post("/financial-records/reconciliations/:id/return", (ctx) => {
    ownerOnly(ctx);
    const { state, rec } = reconInScope(ctx);
    const note = String(ctx.body?.review_note ?? ctx.body?.return_note ?? "").trim();
    if (!note) throw invalid("Say what needs fixing.", { review_note: "REQUIRED" });
    if (note.length > 500) throw invalid("Keep the note under 500 characters.", { review_note: "TOO_LONG" });
    if (rec.status !== "SUBMITTED") throw stale(rec.status);
    rec.status = "RETURNED";
    rec.review_note = note;
    return reconDetail(state, rec);
  });

  r.post("/financial-records/reconciliations/:id/reopen", (ctx) => {
    ownerOnly(ctx);
    const { state, rec } = reconInScope(ctx);
    const reason = String(ctx.body?.reopen_reason ?? "").trim();
    if (!reason) throw invalid("Say why the month is reopened.", { reopen_reason: "REQUIRED" });
    if (reason.length > 500) throw invalid("Keep the reason under 500 characters.", { reopen_reason: "TOO_LONG" });
    if (rec.status !== "SIGNED_OFF") throw stale(rec.status);
    rec.status = "IN_PROGRESS";
    rec.reopen_reason = reason;
    rec.signed_off_at = null;
    rec.signed_off_by_user_id = null;
    rec.submitted_at = null;
    return reconDetail(state, rec);
  });

  r.post("/financial-records/reconciliations/:id/fix", (ctx) => {
    const { state, rec } = reconInScope(ctx);
    if (rec.status !== "RETURNED") throw stale(rec.status);
    rec.status = "IN_PROGRESS";
    return reconDetail(state, rec);
  });
}
