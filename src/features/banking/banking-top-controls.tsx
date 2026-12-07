"use client";

import { BuildingIcon, ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useViewer } from "@/components/layout/use-viewer";
import { orderBranches } from "@/lib/branch-helpers";
import { canAccess } from "@/lib/permissions";
import { useBankingRows } from "./banking-rows-provider";
import { common } from "./content";

export function BankingTopControls() {
  const viewer = useViewer(null);
  const { branch, setBranch } = useBankingRows();
  if (!canAccess(viewer.user, "banking_owner")) return null;
  const active = orderBranches(viewer.branches.filter((b) => b.is_active));
  const current = branch === null ? common.allBranches : (viewer.branches.find((b) => b.branch_id === branch)?.branch_name ?? common.allBranches);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" aria-label={current} className="size-10 gap-2 px-0 md:w-auto md:px-3" />}>
          <BuildingIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="hidden max-w-40 truncate md:inline">{current}</span>
          <ChevronDownIcon aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground md:block" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuRadioGroup value={branch ?? ""} onValueChange={(next) => setBranch(String(next) === "" ? null : String(next))}>
            <DropdownMenuRadioItem value="" closeOnClick className="h-10">
              {common.allBranches}
            </DropdownMenuRadioItem>
            {active.map((b) => (
              <DropdownMenuRadioItem key={b.branch_id} value={b.branch_id} closeOnClick className="h-10">
                {b.branch_name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
