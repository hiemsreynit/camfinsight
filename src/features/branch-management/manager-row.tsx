"use client";

import { useRef } from "react";
import { Loader2Icon, MoreHorizontalIcon } from "lucide-react";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { addedAt, type ManagerStatus } from "@/lib/branch-helpers";
import { formatDate, formatDateTime } from "@/lib/format";
import { initialsOf } from "@/lib/initials";
import type { ManagerRow } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import { cn } from "@/lib/utils";
import { fill, labels, managerList } from "./content";
import { type ManagerAction, managerActions } from "./manager-actions";
import { ResendLabel } from "./resend-link";

export const statusView: Record<ManagerStatus, { tone: StatusTone; label: string }> = {
  PENDING_ACTIVATION: { tone: "info", label: managerList.statusPending },
  INVITATION_EXPIRED: { tone: "warning", label: managerList.statusExpired },
  AWAITING_PASSWORD_CHANGE: { tone: "info", label: managerList.statusAwaiting },
  ACTIVE: { tone: "success", label: managerList.statusActive },
  DEACTIVATED: { tone: "neutral", label: managerList.statusDeactivated },
};

const actionLabel: Record<ManagerAction, string> = {
  reassign: managerList.reassign,
  resend: managerList.resend,
  cancel_invite: managerList.cancelInvite,
  reactivate: managerList.reactivate,
  deactivate: managerList.deactivate,
  remove: managerList.remove,
};

export type ManagerRowProps = {
  row: ManagerRow;
  status: ManagerStatus;
  branch: Branch | undefined;
  /** The action of this row that is waiting (its button shows a spinner and disables), if any */
  busy: ManagerAction | null;
  onAction: (action: ManagerAction, row: ManagerRow, opener: HTMLElement | null) => void;
};

function RowActions({ row, status, busy, onAction }: Omit<ManagerRowProps, "branch">) {
  const trigger = useRef<HTMLButtonElement>(null);
  const set = managerActions[status];
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {set.buttons.map((action) => (
        <Button
          key={action}
          type="button"
          variant="ghost"
          className="h-9 px-2.5 text-primary"
          disabled={busy === action}
          aria-busy={busy === action || undefined}
          onClick={(event) => onAction(action, row, event.currentTarget)}
        >
          {busy === action ? <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" /> : null}
          {action === "resend" ? <ResendLabel row={row} /> : actionLabel[action]}
        </Button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          render={<Button variant="ghost" size="icon" className="size-9" aria-label={fill(labels.actionsFor, { name: row.user.user_name })} />}
        >
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {set.menu.map((action) => (
            <DropdownMenuItem key={action} className="h-10" onClick={() => onAction(action, row, trigger.current)}>
              {actionLabel[action]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function Person({ row }: { row: ManagerRow }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
        {initialsOf(row.user.user_name)}
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{row.user.user_name}</span>
        <span className="text-xs text-muted-foreground">{row.user.email}</span>
      </div>
    </div>
  );
}

function BranchBlock({ status, branch }: { status: ManagerStatus; branch: Branch | undefined }) {
  const name = branch ? (branch.is_active ? branch.branch_name : fill(managerList.branchDeactivated, { branch_name: branch.branch_name })) : "";
  return (
    <div className="flex flex-col">
      <span className="text-sm">{name}</span>
      {status === "PENDING_ACTIVATION" ? <span className="text-xs text-muted-foreground">{managerList.startsWhenAccepted}</span> : null}
    </div>
  );
}

function StatusBlock({ status }: { status: ManagerStatus }) {
  const view = statusView[status];
  return <StatusBadge tone={view.tone}>{view.label}</StatusBadge>;
}

/** What happened last that we know of: when the invitation runs out, or when they joined */
export function activityOf(row: ManagerRow, status: ManagerStatus): string {
  if (status === "PENDING_ACTIVATION") {
    if (row.invited_this_session) return managerList.invitationJustNow;
    return row.invitation.expires_at ? fill(managerList.invitationExpires, { expires_at: formatDateTime(row.invitation.expires_at) }) : managerList.invitationSent;
  }
  if (status === "INVITATION_EXPIRED") return row.invitation.expires_at ? fill(managerList.invitationExpired, { date: formatDate(row.invitation.expires_at) }) : managerList.statusExpired;
  if (status === "DEACTIVATED") return managerList.noAccess;
  return row.invitation.accepted_at ? fill(managerList.joined, { date: formatDate(row.invitation.accepted_at) }) : "-";
}

function Activity({ row, status }: { row: ManagerRow; status: ManagerStatus }) {
  return <span className={cn("text-sm", status === "INVITATION_EXPIRED" ? "text-foreground" : "text-muted-foreground")}>{activityOf(row, status)}</span>;
}

const tint = (row: ManagerRow) => (row.invited_this_session ? "bg-success/5" : undefined);

export function ManagerTableRow(props: ManagerRowProps) {
  const { row, status, branch } = props;
  return (
    <TableRow data-row={row.user.user_id} className={cn("wrap-anywhere", tint(row))}>
      <TableCell className="min-w-56 whitespace-normal">
        <Person row={row} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <BranchBlock status={status} branch={branch} />
      </TableCell>
      <TableCell>
        <StatusBlock status={status} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <Activity row={row} status={status} />
      </TableCell>
      <TableCell className="font-numeric text-sm text-muted-foreground tabular-nums">{formatDate(addedAt(row))}</TableCell>
      <TableCell className="text-right">
        <RowActions row={row} status={status} busy={props.busy} onAction={props.onAction} />
      </TableCell>
    </TableRow>
  );
}

export function ManagerCard(props: ManagerRowProps) {
  const { row, status, branch } = props;
  return (
    <li data-row={row.user.user_id} className={cn("flex flex-col gap-3 p-4 wrap-anywhere", tint(row))}>
      <Person row={row} />
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{managerList.columnBranch}</span>
          <BranchBlock status={status} branch={branch} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{managerList.columnStatus}</span>
          <StatusBlock status={status} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{managerList.columnActivity}</span>
          <Activity row={row} status={status} />
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">{managerList.columnAdded}</span>
          <span className="font-numeric text-sm tabular-nums">{formatDate(addedAt(row))}</span>
        </div>
      </div>
      <RowActions row={row} status={status} busy={props.busy} onAction={props.onAction} />
    </li>
  );
}
