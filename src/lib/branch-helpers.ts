import type { ManagerRow, BusinessRows } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";

export type ManagerStatus =
  | "PENDING_ACTIVATION"
  | "INVITATION_EXPIRED"
  | "AWAITING_PASSWORD_CHANGE"
  | "ACTIVE"
  | "DEACTIVATED";

export function deriveManagerStatus(row: ManagerRow, now: string | number = Date.now()): ManagerStatus {
  if (row.api_status) return row.api_status;
  void now;
  const { user, invitation } = row;
  if (!user.is_active) return "DEACTIVATED";
  if (!user.is_email_verified) {
    // The API provides the invitation's status. Expiry timestamps are not
    // included in the manager list response, so do not infer an expiry date.
    return invitation.status === "INVITED" ? "PENDING_ACTIVATION" : "INVITATION_EXPIRED";
  }
  return user.requires_password_change ? "AWAITING_PASSWORD_CHANGE" : "ACTIVE";
}


// Code-unit order of the lowercased text, so the server render and the browser agree
const byText = (a: string, b: string) => {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
};

export function orderBranches<T extends Pick<Branch, "branch_name" | "is_main_branch">>(branches: T[]): T[] {
  return [...branches].sort(
    (a, b) => Number(b.is_main_branch) - Number(a.is_main_branch) || byText(a.branch_name, b.branch_name),
  );
}

export function branchChoices(branches: Branch[], showInactive: boolean, keep: string | null): Branch[] {
  const shown = branches.filter((branch) => branch.is_active || showInactive || branch.branch_id === keep);
  const active = orderBranches(shown.filter((branch) => branch.is_active));
  const inactive = orderBranches(shown.filter((branch) => !branch.is_active));
  return [...active, ...inactive];
}

export function orderManagers(rows: ManagerRow[]): ManagerRow[] {
  return [...rows].sort((a, b) => byText(a.user.user_name, b.user.user_name) || byText(a.user.email, b.user.email));
}

export const normalizeName = (name: string) => name.trim().toLowerCase();

export function isBranchNameTaken(branches: Branch[], name: string, exceptBranchId?: string): boolean {
  const wanted = normalizeName(name);
  return branches.some((branch) => branch.branch_id !== exceptBranchId && normalizeName(branch.branch_name) === wanted);
}

export function branchManagerOf(managers: ManagerRow[], branch_id: string): ManagerRow | undefined {
  return managers.find((row) => row.user.branch_id === branch_id && row.user.is_active && !row.user.deleted_at);
}

export function deactivatedManagersOf(managers: ManagerRow[], branch_id: string): ManagerRow[] {
  return orderManagers(managers.filter((row) => row.user.branch_id === branch_id && !row.user.is_active && !row.user.deleted_at));
}

export function freeBranches(rows: BusinessRows): Branch[] {
  return orderBranches(rows.branches.filter((branch) => branch.is_active && !branchManagerOf(rows.managers, branch.branch_id)));
}

export const addedAt = (row: ManagerRow) => row.invitation.accepted_at ?? row.invitation.sent_at;
