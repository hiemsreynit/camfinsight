import { deriveManagerStatus, orderBranches, orderManagers, type ManagerStatus } from "@/lib/branch-helpers";
import { paginate, type Page } from "@/lib/page-size";
import type { ManagerRow } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";

type Params = { get(name: string): string | null };

// ---- Branches -----------------------------------------------------------------------------------------
export type BranchStatus = "active" | "inactive" | "all";
export const BRANCH_STATUSES: readonly BranchStatus[] = ["active", "inactive", "all"];

/** By revenue, highest first (the default) or lowest first */
export type BranchSort = "revenue-desc" | "revenue-asc";
export type BranchView = { q: string; status: BranchStatus; sort: BranchSort; page: string | null; page_size: string | null };

export function branchView(params: Params): BranchView {
  const status = BRANCH_STATUSES.find((value) => value === params.get("status")) ?? "active";
  const sort: BranchSort = params.get("sort") === "revenue-asc" ? "revenue-asc" : "revenue-desc";
  return { q: params.get("q") ?? "", status, sort, page: params.get("page"), page_size: params.get("page_size") };
}

/** The branches the view keeps, in its order (all pages): what the table pages through and the export writes */
export function filterBranches(branches: Branch[], view: BranchView, revenueOf?: (branch_id: string) => number | undefined): Branch[] {
  const needle = view.q.trim().toLowerCase();
  const kept = orderBranches(branches).filter(
    (branch) =>
      (view.status === "all" || branch.is_active === (view.status === "active")) &&
      (needle === "" || branch.branch_name.toLowerCase().includes(needle) || (branch.address ?? "").toLowerCase().includes(needle)),
  );
  if (!revenueOf) return kept;
  // Branches without figures (deactivated, or not loaded) stay after the others, in their usual order
  const direction = view.sort === "revenue-asc" ? 1 : -1;
  return kept
    .map((branch, index) => ({ branch, index, revenue: revenueOf(branch.branch_id) }))
    .sort((a, b) =>
      a.revenue === undefined || b.revenue === undefined
        ? (a.revenue === undefined ? 1 : 0) - (b.revenue === undefined ? 1 : 0) || a.index - b.index
        : (a.revenue - b.revenue) * direction || a.index - b.index,
    )
    .map((row) => row.branch);
}

export function queryBranches(branches: Branch[], view: BranchView, revenueOf?: (branch_id: string) => number | undefined): Page<Branch> {
  return paginate(filterBranches(branches, view, revenueOf), view.page, view.page_size);
}

// ---- Managers -----------------------------------------------------------------------------------------
export const MANAGER_STATUSES: readonly ManagerStatus[] = [
  "PENDING_ACTIVATION",
  "INVITATION_EXPIRED",
  "AWAITING_PASSWORD_CHANGE",
  "ACTIVE",
  "DEACTIVATED",
];

export type ManagerView = { q: string; status: ManagerStatus | null; branch: string | null; page: string | null; page_size: string | null };

export function managerView(params: Params): ManagerView {
  const status = MANAGER_STATUSES.find((value) => value === params.get("status")) ?? null;
  return { q: params.get("q") ?? "", status, branch: params.get("branch") || null, page: params.get("page"), page_size: params.get("page_size") };
}

export type ManagerListRow = { row: ManagerRow; status: ManagerStatus };

export function queryManagers(managers: ManagerRow[], view: ManagerView, now: string | number = Date.now()): Page<ManagerListRow> {
  const needle = view.q.trim().toLowerCase();
  const kept = orderManagers(managers.filter((row) => !row.user.deleted_at))
    .map((row) => ({ row, status: deriveManagerStatus(row, now) }))
    .filter(
      ({ row, status }) =>
        (view.status === null || status === view.status) &&
        (view.branch === null || row.user.branch_id === view.branch) &&
        (needle === "" || row.user.user_name.toLowerCase().includes(needle) || row.user.email.toLowerCase().includes(needle)),
    );
  return paginate(kept, view.page, view.page_size);
}
