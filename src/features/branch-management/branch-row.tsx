"use client";

import { useRef } from "react";
import Link from "next/link";
import { MoreHorizontalIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import type { ManagerRow } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import { branchList, fill, labels, rowMenu } from "./content";
import { type ManagerCell, managerCell } from "./manager-cell";
import { useRowLink } from "@/lib/use-row-link";

export type BranchAction = "set_main" | "deactivate" | "reactivate";

function BranchActionsMenu({ branch, onAction }: { branch: Branch; onAction: (action: BranchAction, branch: Branch, trigger: HTMLElement | null) => void }) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: branch.branch_name })} />}
      >
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem className="h-10" render={<Link href={`/branches/${branch.branch_id}`} />}>
          {rowMenu.viewDetails}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" render={<Link href={`/branches/${branch.branch_id}/edit`} />}>
          {rowMenu.editBranch}
        </DropdownMenuItem>
        {branch.is_active && !branch.is_main_branch ? (
          <DropdownMenuItem className="h-10" onClick={() => onAction("set_main", branch, trigger.current)}>
            {rowMenu.setAsMain}
          </DropdownMenuItem>
        ) : null}
        {branch.is_active ? (
          <DropdownMenuItem className="h-10" onClick={() => onAction("deactivate", branch, trigger.current)}>
            {rowMenu.deactivate}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className="h-10" onClick={() => onAction("reactivate", branch, trigger.current)}>
            {rowMenu.reactivate}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ManagerCellView({ cell }: { cell: ManagerCell }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
        {cell.initials}
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{cell.name}</span>
        {cell.notes.map((note) => (
          <span key={note} className="text-xs text-muted-foreground">
            {note}
          </span>
        ))}
      </div>
    </div>
  );
}

function NameBlock({ branch }: { branch: Branch }) {
  return (
    <div className="flex min-w-0 flex-col">
      <Link href={`/branches/${branch.branch_id}`} className="-my-2.5 w-fit rounded-sm py-2.5 text-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
        {branch.branch_name}
        {branch.is_main_branch ? ` ${branchList.main}` : null}
      </Link>
      <span className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
        {branch.address ? <span>{branch.address}</span> : null}
        {branch.contact_information ? <span>{branch.contact_information}</span> : null}
      </span>
    </div>
  );
}

const Status = ({ branch }: { branch: Branch }) => (
  <StatusBadge tone={branch.is_active ? "success" : "neutral"}>{branch.is_active ? branchList.active : branchList.deactivated}</StatusBadge>
);

export function BranchTableRow({
  branch,
  managers,
  onAction,
  overrideFigures,
}: {
  branch: Branch;
  managers: ManagerRow[];
  onAction: (action: BranchAction, branch: Branch, trigger: HTMLElement | null) => void;
  overrideFigures?: { revenue: number; expenses: number; net_profit: number };
}) {
  const figures = overrideFigures;
  const rowLink = useRowLink()(`/branches/${branch.branch_id}`);
  return (
    <TableRow data-row={branch.branch_id} {...rowLink} className={`wrap-anywhere ${rowLink.className}`}>
      <TableCell className="min-w-56 whitespace-normal">
        <NameBlock branch={branch} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <ManagerCellView cell={managerCell(branch, managers)} />
      </TableCell>
      <TableCell>
        <Status branch={branch} />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={figures?.revenue} symbol={false} />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={figures?.expenses} symbol={false} />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={figures?.net_profit} symbol={false} className={figures ? "text-success" : undefined} />
      </TableCell>
      <TableCell className="w-12 text-right">
        <BranchActionsMenu branch={branch} onAction={onAction} />
      </TableCell>
    </TableRow>
  );
}

export function BranchCard({
  branch,
  managers,
  onAction,
  overrideFigures,
}: {
  branch: Branch;
  managers: ManagerRow[];
  onAction: (action: BranchAction, branch: Branch, trigger: HTMLElement | null) => void;
  overrideFigures?: { revenue: number; expenses: number; net_profit: number };
}) {
  const figures = overrideFigures;
  const column = (label: string, amount: number | undefined, tone?: string) => (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">
        <Money amount={amount} symbol={false} className={tone} />
      </dd>
    </div>
  );
  return (
    <li data-row={branch.branch_id} className="flex flex-col gap-3 p-4 wrap-anywhere">
      <div className="flex items-start justify-between gap-2">
        <NameBlock branch={branch} />
        <BranchActionsMenu branch={branch} onAction={onAction} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ManagerCellView cell={managerCell(branch, managers)} />
        <Status branch={branch} />
      </div>
      <dl className="grid grid-cols-3 gap-2">
        {column(branchList.columnRevenue, figures?.revenue)}
        {column(branchList.columnExpenses, figures?.expenses)}
        {column(branchList.columnNetProfit, figures?.net_profit, figures ? "text-success" : undefined)}
      </dl>
    </li>
  );
}
