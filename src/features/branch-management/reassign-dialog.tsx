"use client";

import { useState } from "react";
import { ArrowLeftRightIcon, Building2Icon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { addedAt, freeBranches } from "@/lib/branch-helpers";
import { formatDate } from "@/lib/format";
import { initialsOf } from "@/lib/initials";
import { AppDialog } from "@/components/shared/app-dialog";
import { branchList, fill, labels, reassignDialog } from "./content";
import { ReassignNotices } from "./reassign-notices";
import { WarningNotice } from "@/components/shared/warning-notice";
import type { ReassignController } from "./use-reassign";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

export function ReassignDialog({ controller }: { controller: ReassignController }) {
  const { rows } = useBusinessRows();
  const { pending, close, choose, confirm } = controller;
  // Stays mounted when closed, with what it last showed, so base-ui can return focus
  const [last, setLast] = useState(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const state = controller.state ?? last;
  const manager = state ? rows.managers.find((row) => row.user.user_id === state.user_id) : undefined;
  if (!state || !manager) return null;

  const current = rows.branches.find((branch) => branch.branch_id === manager.user.branch_id);
  const others = freeBranches(rows).filter((branch) => branch.branch_id !== manager.user.branch_id);
  const user_name = manager.user.user_name;
  const selected = controller.state?.branch_id ?? state.branch_id;

  return (
    <AppDialog
      closeLabel={labels.close}
      open={controller.state !== null}
      onOpenChange={(open) => !open && close()}
      pending={pending}
      finalFocus={finalFocusOf(state.opener)}
      title={fill(reassignDialog.title, { user_name })}
      description={reassignDialog.text}
      icon={<ArrowLeftRightIcon />}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {reassignDialog.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={!selected} onClick={confirm}>
            {reassignDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{reassignDialog.currentManager}</span>
        <div data-slot="current-branch" className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
          <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
            {initialsOf(user_name)}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-sm font-medium">{user_name}</span>
            <span className="text-xs text-muted-foreground">
              {current ? fill(reassignDialog.managesSince, { branch_name: current.branch_name, date: formatDate(addedAt(manager)) }) : null}
            </span>
          </span>
        </div>
      </div>

      {others.length === 0 ? (
        <WarningNotice title={reassignDialog.noFreeBranch.title}>
          <p className="text-sm">{reassignDialog.noFreeBranch.text}</p>
        </WarningNotice>
      ) : (
        <div role="group" aria-labelledby="new-branch-label" className="flex flex-col gap-1.5">
          <span id="new-branch-label" className="text-sm font-medium">
            {reassignDialog.newBranch}
          </span>
          <RadioGroup value={selected ?? ""} onValueChange={(value) => choose(String(value))} disabled={pending}>
            {others.map((branch) => (
              <label
                key={branch.branch_id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 has-data-checked:border-primary has-data-checked:bg-accent"
              >
                <RadioGroupItem value={branch.branch_id} />
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                  <Building2Icon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">
                    {branch.branch_name}
                    {branch.is_main_branch ? ` ${branchList.main}` : null}
                  </span>
                  <span className="text-xs text-muted-foreground">{branch.address ? fill(reassignDialog.freeWithAddress, { address: branch.address }) : reassignDialog.free}</span>
                </span>
              </label>
            ))}
          </RadioGroup>
        </div>
      )}

      <ReassignNotices manager={manager} rows={rows} />
    </AppDialog>
  );
}
