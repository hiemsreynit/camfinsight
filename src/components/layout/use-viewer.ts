"use client";

import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { branchScope, type BranchScope } from "@/lib/permissions";
import type { User } from "@/lib/types/authentication";
import type { Branch } from "@/lib/types/business-and-branches";

export type Viewer = {
  user: (User & { user_id: string }) | null;
  /** False until the user is read */
  ready: boolean;
  scope: BranchScope;
  branches: Branch[];
  /** The manager's own branch, or undefined for an owner */
  ownBranch: Branch | undefined;
};

export function useViewer(wantedBranch: string | null): Viewer {
  const { rows } = useBusinessRows();
  const user = useCurrentUser() as (User & { user_id: string }) | null;
  const scope = branchScope(user, wantedBranch);
  return {
    user,
    ready: user !== null,
    scope,
    branches: rows.branches,
    ownBranch: scope.locked ? rows.branches.find((branch) => branch.branch_id === scope.branch_id) : undefined,
  };
}
