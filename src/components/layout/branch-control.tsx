"use client";

import { Building2Icon } from "lucide-react";
import { FilterMenu } from "@/components/shared/filter-menu";
import { orderBranches } from "@/lib/branch-helpers";
import { setSelectedBranch, useSelection } from "@/lib/branch-selection";
import type { Branch } from "@/lib/types/business-and-branches";
import { shellContent as t } from "./shell-content";

export const ALL_BRANCHES = "all";

export function BranchControl({ branches }: { branches: Branch[] }) {
  const { branch_id } = useSelection();
  const active = orderBranches(branches.filter((branch) => branch.is_active));
  const chosen = active.find((branch) => branch.branch_id === branch_id);
  return (
    <div className="flex items-center" data-slot="branch-control">
      <FilterMenu
        triggerLabel={chosen?.branch_name ?? t.allBranches}
        value={chosen?.branch_id ?? ALL_BRANCHES}
        options={[{ value: ALL_BRANCHES, label: t.allBranches }, ...active.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))]}
        onChange={(next) => setSelectedBranch(next === ALL_BRANCHES ? null : next)}
        icon={<Building2Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
        triggerClassName="h-11 gap-2.5 rounded-lg border-border px-4 text-sm font-medium"
      />
    </div>
  );
}

export function BranchFilterControl({ branches, showBranch }: { branches: Branch[]; showBranch: boolean }) {
  if (!showBranch) return null;
  return (
    <div className="hidden items-center gap-2 md:flex">
      <BranchControl branches={branches} />
    </div>
  );
}
