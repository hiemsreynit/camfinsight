import { branchManagerOf, isBranchNameTaken } from "@/lib/branch-helpers";
import type { ManagerRow, BusinessRows } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import { fieldErrors } from "./content";

export const LIMITS = {
  branchName: 50, // branches.branch_name
  userName: 50, // users.user_name
  email: 50, // users.email
} as const;

export const COOLDOWN_SECONDS = 60;

const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function branchNameError(value: string): string | undefined {
  return value.trim() === "" ? fieldErrors.branchNameRequired : undefined;
}

export function fullNameError(value: string): string | undefined {
  return value.trim() === "" ? fieldErrors.fullNameRequired : undefined;
}

export function emailError(value: string): string | undefined {
  return EMAIL_FORMAT.test(value.trim()) ? undefined : fieldErrors.emailInvalid;
}

export function branchChoiceError(branch_id: string): string | undefined {
  return branch_id === "" ? fieldErrors.branchRequired : undefined;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export type NameAnswer = { ok: true } | { ok: false; message: "BRN-M01" };

export function branchNameAnswer(branches: Branch[], name: string, exceptBranchId?: string): NameAnswer {
  return isBranchNameTaken(branches, name, exceptBranchId) ? { ok: false, message: "BRN-M01" } : { ok: true };
}

export type DeactivateBranchAnswer = { message: "BRN-M59" | "BRN-M60" | "BRN-M58" };

export function deactivateBranchAnswer(rows: BusinessRows, branch_id: string): DeactivateBranchAnswer {
  const branch = rows.branches.find((b) => b.branch_id === branch_id);
  if (branch?.is_main_branch) return { message: "BRN-M59" };
  if (branchManagerOf(rows.managers, branch_id)) return { message: "BRN-M60" };
  return { message: "BRN-M58" };
}

export type ReactivateManagerAnswer =
  | { ok: true }
  | { ok: false; message: "BRN-M21" }
  | { ok: false; message: "BRN-M83"; branch_name: string; user_name: string };

export function reactivateManagerAnswer(rows: BusinessRows, user_id: string): ReactivateManagerAnswer {
  const manager = rows.managers.find((row) => row.user.user_id === user_id);
  const branch = rows.branches.find((b) => b.branch_id === manager?.user.branch_id);
  if (branch && !branch.is_active) return { ok: false, message: "BRN-M21" };
  const holder = branch ? branchManagerOf(rows.managers, branch.branch_id) : undefined;
  if (branch && manager && holder && holder.user.user_id !== manager.user.user_id) {
    return { ok: false, message: "BRN-M83", branch_name: branch.branch_name, user_name: manager.user.user_name };
  }
  return { ok: true };
}

export type InviteAnswer =
  | { kind: "refused"; field: "email"; message: "BRN-M37" }
  | { kind: "refused"; field: "branch_id"; message: "BRN-M05" | "BRN-M82" }
  | { kind: "added"; email_sent: boolean; message: "BRN-M26" | "BRN-M07" };

export function inviteAnswer(rows: BusinessRows, email: string): InviteAnswer {
  const wanted = normalizeEmail(email);
  const taken = rows.managers.some((row) => normalizeEmail(row.user.email) === wanted);
  if (taken) return { kind: "refused", field: "email", message: "BRN-M37" };
  return { kind: "added", email_sent: true, message: "BRN-M26" };
}

export type ResendAnswer =
  | { kind: "sent"; email_sent: false; message: "BRN-M20" }
  | { kind: "too_soon"; message: "AUTH-M36"; retry_after_seconds: number }
  | { kind: "sent"; email_sent: true; message: "BRN-M27" };

export function resendAnswer(row: ManagerRow, nowMs: number): ResendAnswer {
  const left = cooldownLeft(row, nowMs);
  if (left > 0) return { kind: "too_soon", message: "AUTH-M36", retry_after_seconds: left };
  return { kind: "sent", email_sent: true, message: "BRN-M27" };
}

export function cooldownLeft(row: Pick<ManagerRow, "last_sent_ms">, nowMs: number): number {
  if (row.last_sent_ms === null) return 0;
  return Math.max(0, Math.ceil((COOLDOWN_SECONDS * 1000 - (nowMs - row.last_sent_ms)) / 1000));
}

export function findBranch(branches: Branch[], branch_id: string): Branch | undefined {
  return branches.find((branch) => branch.branch_id === branch_id);
}

/**
 * A branch's share of the business's revenue this month, and the points it moved since last month, worked back from
 * the branch's and the business's % changes (last month = this month ÷ (1 + change)). Null when there is nothing to
 * divide by or a change is unknown.
 */
export function revenueShare(
  revenue: number,
  revenueChange: number | null,
  total: number,
  totalChange: number | null,
): { share: number | null; share_change: number | null } {
  if (!(total > 0)) return { share: null, share_change: null };
  const share = Math.round((revenue / total) * 1000) / 10;
  if (revenueChange === null || totalChange === null || revenueChange <= -100 || totalChange <= -100) return { share, share_change: null };
  const before = revenue / (1 + revenueChange / 100);
  const totalBefore = total / (1 + totalChange / 100);
  if (!(totalBefore > 0)) return { share, share_change: null };
  return { share, share_change: Math.round((share - (before / totalBefore) * 100) * 10) / 10 };
}
