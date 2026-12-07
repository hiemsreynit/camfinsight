"use client";

import { ArrowLeftRightIcon, UserPlusIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { addedAt, branchManagerOf, deactivatedManagersOf, deriveManagerStatus } from "@/lib/branch-helpers";
import { formatDate } from "@/lib/format";
import { initialsOf } from "@/lib/initials";
import type { BusinessRows } from "@/lib/business-rows";
import type { Branch } from "@/lib/types/business-and-branches";
import { details, fill, header } from "./content";
import { statusView } from "./manager-row";

export function BranchManagerCard({
  branch,
  rows,
  onReassign,
  onInvite,
}: {
  branch: Branch;
  rows: BusinessRows;
  onReassign: (user_id: string, opener: HTMLElement) => void;
  onInvite: (opener: HTMLElement) => void;
}) {
  const holder = branchManagerOf(rows.managers, branch.branch_id);
  const managers = [...(holder ? [holder] : []), ...deactivatedManagersOf(rows.managers, branch.branch_id)];
  const canInvite = branch.is_active && !holder;
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{details.managerCard}</h2>
        {holder ? (
          <Button type="button" variant="ghost" className="-mr-3 h-10 shrink-0 px-3 text-primary" onClick={(event) => onReassign(holder.user.user_id, event.currentTarget)}>
            {details.reassign}
            <ArrowLeftRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {managers.length === 0 ? (
        <div className="flex flex-col gap-0.5">
          <p className="text-sm font-medium">{details.noManagerTitle}</p>
          {branch.is_active ? <p className="text-sm text-muted-foreground">{fill(details.noManagerText, { branch_name: branch.branch_name })}</p> : null}
        </div>
      ) : (
        <ul className="flex flex-col divide-y">
          {managers.map((row) => {
            const view = statusView[deriveManagerStatus(row)];
            return (
              <li key={row.user.user_id} className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 wrap-anywhere">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">
                    {initialsOf(row.user.user_name)}
                  </span>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-sm font-semibold">{row.user.user_name}</span>
                    <span title={row.user.email} className="truncate text-sm text-muted-foreground">
                      {row.user.email}
                    </span>
                    <StatusBadge tone={view.tone} className="mt-1 self-start">
                      {view.label}
                    </StatusBadge>
                  </div>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t pt-3 text-sm">
                  <dt className="text-muted-foreground">{details.managerSinceLabel}</dt>
                  <dd>{formatDate(addedAt(row))}</dd>
                  <dt className="text-muted-foreground">{details.telegram}</dt>
                  <dd>{row.user.telegram_chat_id ? details.linked : details.notLinked}</dd>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
      {canInvite ? (
        <Button type="button" variant="outline" className="h-10 self-start px-4" onClick={(event) => onInvite(event.currentTarget)}>
          <UserPlusIcon aria-hidden="true" />
          {header.inviteManager}
        </Button>
      ) : null}
    </section>
  );
}
