"use client";

import { BranchControl } from "@/components/layout/branch-control";
import type { Branch } from "@/lib/types/business-and-branches";

export function DashboardToolbar({ branches, showBranch }: { branches: Branch[]; showBranch: boolean }) {
  if (!showBranch) return null;
  return (
    <div data-slot="dashboard-toolbar" className="flex flex-wrap items-center justify-end gap-2 md:hidden">
      <BranchControl branches={branches} />
    </div>
  );
}
