import { paginate } from "@/lib/page-size";
import type { ImportStep, StatementLine } from "@/lib/types/banking";
import {
  categorizeTransactionsAction,
  linkStatementLineToBillAction,
  matchStatementLineAction,
  postSingleStatementLineAction,
  rejectStatementLineSuggestionAction,
  returnReconciliationAction,
  setStatementLineCategoryAction,
  signOffReconciliationAction,
  submitReconciliationAction,
  unmatchStatementLineAction,
} from "./actions";
import { fill, m } from "./content";
import {
  confirmMatch,
  categorySourceFor,
  createFromLine,
  declineMatch,
  deleteImport,
  isPosted,
  linesOfImport,
  linkRecord,
  postLine,
  reopenRecon,
  returnRecon,
  setImportStep,
  signOffRecon,
  submitRecon,
  unlinkLine,
} from "./banking-rows";
import {
  fail,
  forbidden,
  importInScope,
  inScope,
  invalid,
  invalidState,
  notFound,
  ok,
  readGuard,
  reconInScope,
  toImport,
  toLine,
  toReconciliation,
  tooLong,
  userName,
  withRemote,
  writeGuard,
  type Env,
  type ImportDto,
  type LineDto,
  type ReconciliationDto,
  type Result,
} from "./banking-env";
import {
  canComplete,
  isNeedReviewLine,
  needsActionLine,
  hasSuggestion,
  isAcceptable,
  isLatestSigned,
  isLockedStatus,
  isRuleSuggestion,
  monthLabel,
  normalise,
  signOffBlocker,
  sortQueue,
  wouldPost,
  MAX_RETURN_REASON,
  characterCount,
  extensionOf,
} from "./rules";

const ownerId = (env: Env) => ({ user_id: env.caller.user_id });

export type LineQuery = {
  uncategorised?: boolean;
  branch_id?: string | null;
  statement_import_id?: string;
  /** step 2: needs_review · all · duplicates; step 3: review_all · still_to_fix · fixed; step 4: reconcile_all · needs_action · matched · new */
  tab?: string | null;
  page?: string | null;
  size?: string | null;
};
export type LineList = { rows: LineDto[]; total: number; page: number; page_size: number; with_suggestion: number };

function tabFilter(line: StatementLine, tab: string | null | undefined): boolean {
  switch (tab) {
    case "needs_review":
      return isNeedReviewLine(line);
    case "still_to_fix":
      return line.review_status !== "FIXED";
    case "fixed":
      return line.review_status === "FIXED";
    case "needs_action":
      return needsActionLine(line);
    case "matched":
      return line.match_status === "MATCHED";
    case "new":
      return line.match_status === "NEW";
    default:
      return true;
  }
}

export function getStatementLines(env: Env, q: LineQuery = {}): Result<LineList | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const { rows } = env;
  if (q.statement_import_id && !importInScope(env, q.statement_import_id)) return notFound(env);
  const source = q.statement_import_id ? linesOfImport(rows, q.statement_import_id) : rows.lines;
  const dtos: LineDto[] = [];
  for (const line of source) {
    const dto = toLine(env, line);
    if (!dto) continue;
    const account = rows.accounts.find((a) => a.financial_account_id === dto.financial_account_id)!;
    if (!inScope(env, account)) continue;
    if (!q.statement_import_id && env.caller.is_owner && q.branch_id && account.branch_id !== q.branch_id) continue;
    const imp = rows.imports.find((i) => i.statement_import_id === line.statement_import_id)!;
    if (imp.import_status === "FAILED") continue;
    if (q.tab === "duplicates") {
      if (!line.is_duplicate) continue;
    } else {
      if (line.is_duplicate) continue;
      if (q.uncategorised && line.transaction_category_id !== null) continue;
      if (!tabFilter(line, q.tab)) continue;
    }
    dtos.push(dto);
  }
  const ordered = q.uncategorised
    ? sortQueue(dtos.map((line) => ({ line, account_name: line.account_name }))).map((x) => x.line)
    : [...dtos].sort((a, b) => (a.line_date < b.line_date ? 1 : a.line_date > b.line_date ? -1 : a.statement_line_id < b.statement_line_id ? -1 : 1));
  const page = q.size === undefined || q.size === null ? { rows: ordered, total: ordered.length, page: 1, page_size: ordered.length || 1 } : paginate(ordered, q.page ?? null, q.size);
  return ok({ ...page, with_suggestion: ordered.filter(hasSuggestion).length });
}

export type LineAction = "ACCEPT_SUGGESTION" | "SET_CATEGORY" | "CONFIRM_MATCH" | "LINK" | "CREATE" | "NOT_A_MATCH" | "UNLINK";
export type LinesBody = {
  /** Owner only: the branch for lines of a business-wide account (the switcher's branch); null = All branches */
  branch_id?: string | null;
  action: LineAction; statement_line_ids: string[]; transaction_category_id?: string | null; matched_record_type?: StatementLine["matched_record_type"]; matched_record_id?: string | null };
export type LinesResult = { accepted: number; skipped: number; lines: LineDto[] };

const NEEDS: Record<LineAction, StatementLine["match_status"] | null> = {
  ACCEPT_SUGGESTION: null,
  SET_CATEGORY: null,
  CONFIRM_MATCH: "SUGGESTED",
  LINK: "UNMATCHED",
  CREATE: "UNMATCHED",
  NOT_A_MATCH: "SUGGESTED",
  UNLINK: "MATCHED",
};

export function patchStatementLines(env: Env, body: LinesBody): Result<LinesResult | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  let rows = env.rows;
  const targets: StatementLine[] = [];
  for (const id of body.statement_line_ids) {
    const line = rows.lines.find((l) => l.statement_line_id === id);
    const imp = line ? rows.imports.find((i) => i.statement_import_id === line.statement_import_id) : undefined;
    const account = imp ? rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
    if (!line || !imp || !account || !inScope(env, account)) return notFound(env); // 1
    targets.push(line);
  }
  const knownCategory = (id: string | null | undefined) => !!id && rows.categories.some((c) => c.transaction_category_id === id);
  const oneLine = body.action === "NOT_A_MATCH" || body.action === "UNLINK";
  if (oneLine && body.statement_line_ids.length !== 1) return invalid({ statement_line_ids: "M55" });
  if (body.action === "SET_CATEGORY" && !knownCategory(body.transaction_category_id)) return invalid({ transaction_category_id: "M70" });
  if (body.action === "LINK" && (!body.matched_record_type || !body.matched_record_id)) return invalid({ matched_record_id: "M55" });
  if ((body.action === "CONFIRM_MATCH" || body.action === "LINK" || body.action === "CREATE") && targets.some((l) => l.transaction_category_id === null && !knownCategory(body.transaction_category_id))) return invalid({ transaction_category_id: "M70" });
  const locked = targets.some((line) => {
    const imp = rows.imports.find((i) => i.statement_import_id === line.statement_import_id)!;
    return isLockedStatus(rows.reconciliations.find((r) => r.reconciliation_id === imp.reconciliation_id)?.status);
  });
  if (locked) return invalidState();
  const needs = NEEDS[body.action];
  if (needs !== null && targets.some((l) => l.match_status !== needs)) return invalidState(m.M53);
  const posts = (line: StatementLine) => {
    const posted = isPosted(rows, line.statement_line_id);
    switch (body.action) {
      case "ACCEPT_SUGGESTION":
        return line.transaction_category_id === null && isAcceptable(line) && wouldPost(line, posted);
      case "SET_CATEGORY":
        return wouldPost(line, posted);
      case "CREATE":
        return !posted;
      case "NOT_A_MATCH":
        return line.transaction_category_id !== null;
      default:
        return false;
    }
  };
  if (env.rate === null && targets.some(posts)) return fail(409, "EXCHANGE_RATE_MISSING", m.M71);
  let accepted = 0;
  let skipped = 0;
  const actor = ownerId(env);
  for (const original of targets) {
    const line = rows.lines.find((l) => l.statement_line_id === original.statement_line_id)!;
    const id = line.statement_line_id;
    switch (body.action) {
      case "ACCEPT_SUGGESTION": {
        if (line.transaction_category_id !== null) break; // already categorised: left alone, not counted
        if (!isAcceptable(line)) {
          skipped += 1;
          break;
        }
        rows = postLine(rows, id, line.suggested_category_id!, isRuleSuggestion(line) ? "RULE" : "AI", actor, env.rate);
        accepted += 1;
        break;
      }
      case "SET_CATEGORY": {
        rows = postLine(rows, id, body.transaction_category_id!, categorySourceFor(line, body.transaction_category_id!), actor, env.rate);
        accepted += 1;
        break;
      }
      case "CONFIRM_MATCH":
        rows = confirmMatch(rows, id, body.transaction_category_id ?? null, actor);
        accepted += 1;
        break;
      case "LINK":
        rows = linkRecord(rows, id, { type: body.matched_record_type!, id: body.matched_record_id! }, body.transaction_category_id ?? null, actor);
        accepted += 1;
        break;
      case "CREATE":
        rows = createFromLine(rows, id, body.transaction_category_id ?? null, actor, env.rate);
        accepted += 1;
        break;
      case "NOT_A_MATCH":
        rows = declineMatch(rows, id, actor, env.rate);
        accepted += 1;
        break;
      case "UNLINK":
        rows = unlinkLine(rows, id);
        accepted += 1;
        break;
    }
  }
  const next = { ...env, rows };
  const lines = body.statement_line_ids.map((id) => rows.lines.find((l) => l.statement_line_id === id)!).map((l) => toLine(next, l)!).filter(Boolean);
  return withRemote(ok({ accepted, skipped, lines }, rows, skipped > 0 ? fill(m.M39, { accepted, skipped }) : ""), async () => {
    for (const original of targets) {
      const id = original.statement_line_id;
      const imp = env.rows.imports.find((i) => i.statement_import_id === original.statement_import_id);
      const account = imp ? env.rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
      const branchId = postingBranch(env, account, body.branch_id);

      switch (body.action) {
        case "ACCEPT_SUGGESTION": {
          if (original.transaction_category_id !== null || !isAcceptable(original)) break;
          const catId = original.suggested_category_id;
          if (!catId) break;
          if (original.match_status === "MATCHED" && original.matched_record_id) {
            const categorised = await categorizeTransactionsAction([original.matched_record_id], catId);
            if (!categorised.ok && categorised.code === "TRANSACTION_NOT_REVERSIBLE") return categorised;
          } else if (original.match_status === "SUGGESTED") {
            // create_new false: finance links the record already suggested for this line (a receipt posted after the
            // import, say), so the same money is never counted twice
            const res = await postSingleStatementLineAction(id, {
              create_new: false,
              branch_id: branchId,
              business_category_id: catId,
            });
            if (!res.ok) return res;
          } else {
            // No record yet: only keep the category. The record is created when the statement is completed, and only if
            // nothing in the books matches the line by then
            const res = await setStatementLineCategoryAction(id, catId);
            if (!res.ok) return res;
          }
          break;
        }
        case "SET_CATEGORY": {
          const catId = body.transaction_category_id!;
          if (original.match_status === "MATCHED" && original.matched_record_id) {
            const categorised = await categorizeTransactionsAction([original.matched_record_id], catId);
            if (!categorised.ok && categorised.code === "TRANSACTION_NOT_REVERSIBLE") return categorised;
          } else if (original.match_status === "SUGGESTED") {
            const res = await postSingleStatementLineAction(id, {
              create_new: false,
              branch_id: branchId,
              business_category_id: catId,
            });
            if (!res.ok) return res;
          } else {
            const res = await setStatementLineCategoryAction(id, catId);
            if (!res.ok) return res;
          }
          break;
        }
        case "CONFIRM_MATCH": {
          if (original.matched_record_id) {
            const res = await matchStatementLineAction(id, original.matched_record_id);
            if (!res.ok) return res;
            if (body.transaction_category_id) {
              const categorised = await categorizeTransactionsAction([original.matched_record_id], body.transaction_category_id);
              if (!categorised.ok && categorised.code === "TRANSACTION_NOT_REVERSIBLE") return categorised;
            }
          }
          break;
        }
        case "LINK": {
          if (body.matched_record_type === "TRANSACTION" && body.matched_record_id) {
            const res = await matchStatementLineAction(id, body.matched_record_id);
            if (!res.ok) return res;
          } else if (body.matched_record_type === "BILL" && body.matched_record_id) {
            const res = await linkStatementLineToBillAction(id, body.matched_record_id, "BANK");
            if (!res.ok) return res;
          }
          break;
        }
        case "CREATE": {
          const catId = body.transaction_category_id ?? original.transaction_category_id;
          const res = await postSingleStatementLineAction(id, {
            create_new: true,
            branch_id: branchId,
            business_category_id: catId,
          });
          if (!res.ok) return res;
          break;
        }
        case "NOT_A_MATCH": {
          const res = await rejectStatementLineSuggestionAction(id);
          if (!res.ok) return res;
          break;
        }
        case "UNLINK": {
          // A record made from this line is reversed by finance; the category kept on the line is cleared too, so the line
          // goes back to needing a decision
          const res = await unmatchStatementLineAction(id);
          if (!res.ok) return res;
          if (original.match_status === "NEW") {
            const cleared = await setStatementLineCategoryAction(id, null);
            if (!cleared.ok) return cleared;
          }
          break;
        }
      }
    }
    return { ok: true };
  });
}

export type ImportQuery = { search?: string; /** Owner only, from the switcher: business-wide accounts' imports come only under All branches. */ branch_id?: string | null; financial_account_id?: string | null; import_status?: string | null; period_month?: string | null; from?: string | null; page?: string | null; size?: string | null };
export type ImportList = { rows: ImportDto[]; total: number; page: number; page_size: number };

export function getStatementImports(env: Env, q: ImportQuery = {}): Result<ImportList | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const text = normalise(q.search ?? "");
  const list = env.rows.imports
    .filter((imp) => {
      const account = env.rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id);
      if (!account || !inScope(env, account)) return false;
      if (env.caller.is_owner && q.branch_id && account.branch_id !== q.branch_id) return false;
      if (text && !imp.file_name.toLowerCase().includes(text)) return false;
      if (q.financial_account_id && (account.till_group_id ?? account.financial_account_id) !== q.financial_account_id) return false;
      if (q.import_status && imp.import_status !== q.import_status) return false;
      if (q.period_month && imp.period_month !== q.period_month) return false;
      if (q.from && imp.imported_at && imp.imported_at.slice(0, 10) < q.from) return false;
      return true;
    })
    .sort((a, b) => (b.imported_at ?? "").localeCompare(a.imported_at ?? "") || b.statement_import_id.localeCompare(a.statement_import_id));
  const page = paginate(list, q.page ?? null, q.size ?? null);
  return ok({ ...page, rows: page.rows.map((i) => toImport(env, i)!) });
}

export function getStatementImport(env: Env, id: string): Result<ImportDto | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const imp = importInScope(env, id);
  if (!imp) return notFound(env);
  return ok(toImport(env, imp));
}

export type ImportFile = { file_name: string; kind: "rebuilt" | "placeholder"; columns: string[]; rows: (string | number)[][] };

export function getImportFile(env: Env, id: string): Result<ImportFile | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const imp = importInScope(env, id);
  if (!imp) return notFound(env);
  const ext = extensionOf(imp.file_name);
  if (ext !== "csv" && ext !== "xlsx") return ok({ file_name: imp.file_name, kind: "placeholder", columns: ["file"], rows: [[imp.file_name]] });
  const lines = linesOfImport(env.rows, id);
  return ok({ file_name: imp.file_name, kind: "rebuilt", columns: ["line_date", "description", "reference_number", "amount"], rows: lines.map((l) => [l.line_date, l.description, l.reference_number ?? "", l.amount]) });
}

export function patchStatementImport(env: Env, id: string, body: { current_step: ImportStep }): Result<ImportDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  const imp = importInScope(env, id);
  if (!imp) return notFound(env);
  const rec = env.rows.reconciliations.find((r) => r.reconciliation_id === imp.reconciliation_id);
  if (rec?.status === "SIGNED_OFF") return invalidState();
  const rows = setImportStep(env.rows, id, body.current_step);
  const next = { ...env, rows };
  // finance-service keeps no wizard step (there is no PATCH for it): the step is this screen's own state, so the
  // "backend" part succeeds at once and applies the same change. Without it, moving to the next step showed
  // "This banking operation is not available through the connected backend."
  return withRemote(ok(toImport(next, rows.imports.find((i) => i.statement_import_id === id)!), rows, m.M46Draft), async () => ({
    ok: true,
    rows: (current) => setImportStep(current, id, body.current_step),
  }));
}

export function deleteStatementImport(env: Env, id: string): Result<null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  const imp = importInScope(env, id);
  if (!imp) return notFound(env);
  const lineIds = new Set(linesOfImport(env.rows, id).map((l) => l.statement_line_id));
  const posted = env.rows.transactions.some((t) => t.statement_line_id !== null && lineIds.has(t.statement_line_id));
  if (posted || imp.import_status === "COMPLETED") return invalidState();
  return { status: 204, body: { success: true, code: "NO_CONTENT", message: "", data: null, timestamp: new Date().toISOString() }, rows: deleteImport(env.rows, id) };
}

export function getReconciliation(env: Env, id: string): Result<ReconciliationDto | null> {
  const guard = readGuard(env);
  if (guard) return guard;
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  return ok(toReconciliation(env, rec));
}

export function patchReconciliation(env: Env, id: string): Result<ReconciliationDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  if (rec.status !== "DRAFT" && rec.status !== "RETURNED") return invalidState();
  // Nothing to save here: the reconciliation's lines are saved as they change (match, exclude, adjust...).
  return withRemote(ok(toReconciliation(env, rec), env.rows, m.M46Draft), async () => ({ ok: true }));
}

/**
 * A business-wide account has no branch, and finance needs one for the records it creates (managers get theirs
 * automatically): the account's own branch, else the one asked for, else the owner's switcher branch or the main branch.
 */
function postingBranch(env: Env, account: { branch_id: string | null } | undefined, chosen?: string | null): string | null {
  return (
    account?.branch_id ??
    chosen ??
    (env.caller.is_owner ? (env.branches.find((b) => b.is_main_branch && b.is_active) ?? env.branches.find((b) => b.is_active))?.branch_id : null) ??
    null
  );
}

export function postSubmit(env: Env, id: string): Result<ReconciliationDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  if (rec.status !== "DRAFT" && rec.status !== "RETURNED") return invalidState();
  const dto = toReconciliation(env, rec)!;
  if (!canComplete(dto.difference, dto.needs_action)) return fail(409, "RECONCILIATION_NOT_BALANCED", m.M54);
  const rows = submitRecon(env.rows, id, ownerId(env));
  const next = { ...env, rows };
  const imp = env.rows.imports.find((i) => i.reconciliation_id === id);
  return withRemote(ok(toReconciliation(next, rows.reconciliations.find((r) => r.reconciliation_id === id)!), rows, fill(m.M46Submitted, { month: monthLabel(rec.period_month) })), async () => {
    const account = imp ? env.rows.accounts.find((a) => a.financial_account_id === imp.financial_account_id) : undefined;
    const answer = await submitReconciliationAction(id, imp?.statement_import_id, postingBranch(env, account));
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export function postSignOff(env: Env, id: string): Result<ReconciliationDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  if (rec.status !== "SUBMITTED") return invalidState();
  const blocker = signOffBlocker(rec, env.rows.reconciliations, env.rows.imports);
  if (blocker !== null) return fail(409, "PREVIOUS_MONTH_OPEN", fill(m.M44, { month: monthLabel(blocker) }));
  const rows = signOffRecon(env.rows, id, ownerId(env));
  const next = { ...env, rows };
  return withRemote(ok(toReconciliation(next, rows.reconciliations.find((r) => r.reconciliation_id === id)!), rows, fill(m.M46SignedOff, { month: monthLabel(rec.period_month) })), async () => {
    const answer = await signOffReconciliationAction(id);
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export function postReturn(env: Env, id: string, body: { return_reason: string }): Result<ReconciliationDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  const reason = body.return_reason.trim();
  if (characterCount(reason) > MAX_RETURN_REASON) return tooLong("return_reason");
  if (reason === "") return invalid({ return_reason: "M27" });
  if (rec.status !== "SUBMITTED" || rec.submitted_by === env.caller.user_id) return invalidState();
  const rows = returnRecon(env.rows, id, ownerId(env), reason);
  const next = { ...env, rows };
  const dto = toReconciliation(next, rows.reconciliations.find((r) => r.reconciliation_id === id)!);
  return withRemote(ok(dto, rows, fill(m.M46Returned, { month: monthLabel(rec.period_month), name: userName(env, rec.submitted_by) ?? "" })), async () => {
    const answer = await returnReconciliationAction(id, reason);
    if (!answer.ok) return answer;
    return { ok: true };
  });
}

export function postReopen(env: Env, id: string): Result<ReconciliationDto | null> {
  const guard = writeGuard(env);
  if (guard) return guard;
  if (!env.caller.is_owner) return forbidden();
  const rec = reconInScope(env, id);
  if (!rec) return notFound(env);
  if (!isLatestSigned(rec, env.rows.reconciliations)) return invalidState();
  const rows = reopenRecon(env.rows, id, ownerId(env));
  const next = { ...env, rows };
  return ok(toReconciliation(next, rows.reconciliations.find((r) => r.reconciliation_id === id)!), rows, fill(m.M46Reopened, { month: monthLabel(rec.period_month) }));
}

