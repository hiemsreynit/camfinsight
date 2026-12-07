"use client";

import { DownloadIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ManagerRow } from "@/lib/business-rows";
import { toCsv } from "@/lib/csv";
import { downloadBytes, MIME } from "@/lib/download";
import { phnomPenhDay } from "@/lib/format";
import type { Branch } from "@/lib/types/business-and-branches";
import { toXlsx } from "@/lib/xlsx";
import { branchList } from "./content";
import { managerCell } from "./manager-cell";

type Figures = { revenue: number; expenses: number; net_profit: number } | undefined;

/** The table as a file: every branch the search and status keep (all pages), with its figures */
export function BranchExport({ branches, managers, figuresOf }: { branches: Branch[]; managers: ManagerRow[]; figuresOf: (branch_id: string) => Figures }) {
  function run(format: "csv" | "xlsx") {
    if (branches.length === 0) {
      notify({ title: branchList.exportEmpty, tone: "warning" });
      return;
    }
    const columns = [
      branchList.columnBranch,
      branchList.columnAddress,
      branchList.columnManager,
      branchList.columnStatus,
      branchList.columnRevenue,
      branchList.columnExpenses,
      branchList.columnNetProfit,
    ];
    const rows = branches.map((branch) => {
      const figures = figuresOf(branch.branch_id);
      return [
        branch.is_main_branch ? `${branch.branch_name} ${branchList.main}` : branch.branch_name,
        branch.address ?? "",
        managerCell(branch, managers).name,
        branch.is_active ? branchList.active : branchList.deactivated,
        figures ? figures.revenue : "",
        figures ? figures.expenses : "",
        figures ? figures.net_profit : "",
      ];
    });
    const name = `${branchList.exportFile}-${phnomPenhDay(new Date())}`;
    if (format === "csv") downloadBytes(`${name}.csv`, toCsv(columns, rows), MIME.csv);
    else downloadBytes(`${name}.xlsx`, toXlsx(branchList.exportFile, columns, rows) as BlobPart, MIME.xlsx);
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="outline" className="h-10 gap-2 px-4" />}>
        <DownloadIcon aria-hidden="true" />
        {branchList.export}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem className="h-10" onClick={() => run("csv")}>
          {branchList.exportCsv}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" onClick={() => run("xlsx")}>
          {branchList.exportXlsx}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
