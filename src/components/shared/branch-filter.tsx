"use client";

import { useState } from "react";
import { FilterMenu } from "@/components/shared/filter-menu";
import { DropdownMenuCheckboxItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { branchChoices } from "@/lib/branch-helpers";
import { fill } from "@/lib/fill";
import type { Branch } from "@/lib/types/business-and-branches";

export type BranchFilterLabels = { allBranches: string; branchFilter: string; showInactive: string };

export function BranchFilter({
  branches,
  value,
  onChange,
  labels,
}: {
  branches: Branch[];
  value: string | null;
  onChange: (branch_id: string | null) => void;
  labels: BranchFilterLabels;
}) {
  const [showInactive, setShowInactive] = useState(false);
  const choices = branchChoices(branches, showInactive, value);
  const current = choices.find((branch) => branch.branch_id === value);
  const options = [{ value: "", label: labels.allBranches }, ...choices.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))];
  return (
    <FilterMenu
      triggerLabel={fill(labels.branchFilter, { branch: value === null ? labels.allBranches : (current?.branch_name ?? labels.allBranches) })}
      value={value ?? ""}
      options={options}
      onChange={(next) => onChange(next === "" ? null : next)}
    >
      <DropdownMenuSeparator />
      <DropdownMenuCheckboxItem checked={showInactive} onCheckedChange={setShowInactive} className="h-10">
        {labels.showInactive}
      </DropdownMenuCheckboxItem>
    </FilterMenu>
  );
}
