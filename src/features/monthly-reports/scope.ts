import { branchScope } from "@/lib/permissions";
import type { RoleName } from "@/lib/types/authentication";
import type { Branch } from "@/lib/types/business-and-branches";
import { ALL_SCOPE, type ScopeKey } from "./types";

export type ReportScope = {
  kind: "all" | "branch" | "none";
  branch_id: string | null;
  locked: boolean;
  key: ScopeKey | null;
};

export function resolveReportScope(
  user: { role_name: RoleName; branch_id?: string | null } | null,
  selection: string | null,
  branches: Pick<Branch, "branch_id" | "is_active">[],
): ReportScope {
  const { locked, branch_id } = branchScope(user, selection);
  const chosen = locked ? branch_id : branches.some((branch) => branch.branch_id === branch_id && branch.is_active) ? branch_id : null;
  if (chosen === null) return locked ? { kind: "none", branch_id: null, locked, key: null } : { kind: "all", branch_id: null, locked, key: ALL_SCOPE };
  const isKnownBranch = branches.some((branch) => branch.branch_id === chosen && branch.is_active);
  return isKnownBranch ? { kind: "branch", branch_id: chosen, locked, key: chosen } : { kind: "none", branch_id: chosen, locked, key: null };
}
