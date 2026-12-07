"use client";

import { BranchFilter as SharedBranchFilter } from "@/components/shared/branch-filter";
import type { Branch } from "@/lib/types/business-and-branches";
import { labels } from "./content";

export function BranchFilter({ branches, value, onChange }: { branches: Branch[]; value: string | null; onChange: (branch_id: string | null) => void }) {
  return (
    <SharedBranchFilter
      branches={branches}
      value={value}
      onChange={onChange}
      labels={{ allBranches: labels.allBranches, branchFilter: labels.branchFilter, showInactive: labels.showInactive }}
    />
  );
}
