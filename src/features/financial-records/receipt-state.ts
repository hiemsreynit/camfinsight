import type { ReceiptDetail, ReceiptHistoryEntry, ReceiptStatus } from "@/lib/types/receipts";
import { fill, receiptDetails, statusLabels } from "./content";
import type { HistoryEntry } from "./history-card";

/** A receipt in these statuses is edited, posted or discarded; in the others it is read-only */
export const isOpenStatus = (status: ReceiptStatus) => status === "NEEDS_REVIEW" || status === "POSSIBLE_DUPLICATE";

export type DuplicateView =
  /** Not a possible duplicate */
  | { kind: "none" }
  /** The match is in the caller's scope and is a receipt */
  | { kind: "receipt"; id: string }
  /** The match is in the caller's scope and is a transaction */
  | { kind: "transaction"; id: string }
  /** The match is outside a manager's branch: the only thing shown is the warning, no link, no details */
  | { kind: "other_branch" }
  /** A possible duplicate with no match kept (the match was discarded): the warning text alone */
  | { kind: "unknown" };

/** What the compare panel of a receipt shows, from the receipt's own `duplicate_match_scope` and the ids the server left in it */
export function duplicateView(detail: Pick<ReceiptDetail, "status" | "duplicate_match_scope" | "duplicate_of_receipt_id" | "duplicate_of_transaction_id">): DuplicateView {
  if (detail.status !== "POSSIBLE_DUPLICATE") return { kind: "none" };
  if (detail.duplicate_match_scope === "OTHER_BRANCH") return { kind: "other_branch" };
  if (detail.duplicate_match_scope === "SAME_SCOPE") {
    if (detail.duplicate_of_transaction_id) return { kind: "transaction", id: detail.duplicate_of_transaction_id };
    if (detail.duplicate_of_receipt_id) return { kind: "receipt", id: detail.duplicate_of_receipt_id };
  }
  return { kind: "unknown" };
}

/** The columns of a receipt's `UPDATED` log row: what the row says changed, as `{ field: value }` JSON */
const changedColumns = (value: string | null): Record<string, unknown> => {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const FIELD_LABELS: Record<string, string> = receiptDetails.historyFields;
const STATUS_LABELS: Record<string, string> = statusLabels;

/**
 * What an `UPDATED` row says in words: the fields that changed by name, "Duplicate match changed" for a change of the
 * match (never the ids of what it matched), and the new status when the save changed it.
 */
export function updatedDetail(previous: string | null, next: string | null): string | null {
  const columns = { ...changedColumns(previous), ...changedColumns(next) };
  const parts: string[] = [];
  const fields = Object.keys(columns).flatMap((key) => (key in FIELD_LABELS ? [FIELD_LABELS[key]] : []));
  if (fields.length > 0) parts.push(fill(receiptDetails.historyChanged, { fields: fields.join(", ") }));
  if ("duplicate_of_transaction_id" in columns || "duplicate_of_receipt_id" in columns) parts.push(receiptDetails.historyDuplicate);
  const status = changedColumns(next).status;
  if (typeof status === "string") parts.push(fill(receiptDetails.historyStatus, { status: STATUS_LABELS[status] ?? status }));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The history card's entries: what each change log row says in words, the reversal's reason, what an edit changed */
export function historyEntries(history: ReceiptHistoryEntry[], actorName: (id: string | null) => string | null): HistoryEntry[] {
  const titles: Record<string, string> = receiptDetails.historyActions;
  return history.map((entry) => ({
    id: entry.change_log_id,
    title: titles[entry.action] ?? entry.action,
    by: actorName(entry.user_id),
    at: entry.change_at,
    detail: entry.action === "REVERSED" && entry.new_value ? fill(receiptDetails.historyReason, { reason: entry.new_value }) : entry.action === "UPDATED" ? updatedDetail(entry.previous_value, entry.new_value) : null,
  }));
}

/** The vendor of a transaction as finance-service answers it (`counterparty_name`); null when there is none */
export const counterpartyOf = (transaction: { counterparty_name?: string | null }): string | null => transaction.counterparty_name?.trim() || null;

/**
 * The page (from 0, as the API counts) the list should show once a page has come back: a page past the end has no rows, so
 * the list moves to the last one (`total_pages - 1`); a page that has rows, or a list with no pages, stays as it is.
 */
export const pageToShow = (page: number, totalPages: number) => (totalPages > 0 && page >= totalPages ? totalPages - 1 : page);

/** A receipt id is a UUID; anything else is not a receipt, and the API is not asked */
export const isReceiptId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/**
 * The form field a refused save is about, by the error's code: a turned-off branch (M31 for an owner, M32 for a manager)
 * belongs to the branch field, or to "Paid from" when the account gave the branch; null when the code names no field.
 */
export function refusedField(code: string, { branchFromAccount }: { branchFromAccount: boolean }): "branch_id" | "financial_account_id" | null {
  if (code === "BRANCH_INACTIVE") return branchFromAccount ? "financial_account_id" : "branch_id";
  return null;
}
