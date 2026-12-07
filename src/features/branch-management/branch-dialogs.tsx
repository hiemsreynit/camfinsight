"use client";

import { useState } from "react";
import Link from "next/link";
import { BanIcon, HistoryIcon, RotateCcwIcon, ShieldAlertIcon, StarIcon, UsersIcon } from "lucide-react";
import { PendingButton } from "@/components/shared/pending-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { branchManagerOf } from "@/lib/branch-helpers";
import { cn } from "@/lib/utils";
import { AppDialog, Point } from "@/components/shared/app-dialog";
import { deactivateDialog, fill, hasManagersDialog, labels, mainProtectedDialog, reactivateDialog, setMainDialog } from "./content";
import type { BranchActionsController } from "./use-branch-actions";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

const iconTile = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4";

export function BranchDialogs({ controller }: { controller: BranchActionsController }) {
  const { rows } = useBusinessRows();
  const { pending, close, confirm, setUnderstood } = controller;
  // The dialogs stay mounted when they close, with what they last showed, so base-ui can return focus
  const [last, setLast] = useState(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const state = last && controller.state ? controller.state : last;
  const open = (kind: string) => controller.state?.kind === kind;
  const branch = state ? rows.branches.find((b) => b.branch_id === state.branch_id) : undefined;
  if (!state || !branch) return null;
  const name = branch.branch_name;
  const finalFocus = finalFocusOf(state.opener);
  const hasManager = branchManagerOf(rows.managers, branch.branch_id) !== undefined;

  return (
    <>
      <AppDialog
        icon={<StarIcon />}
        closeLabel={labels.close}
        open={open("set_main")}
        onOpenChange={(open) => !open && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(setMainDialog.title, { branch_name: name })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {setMainDialog.cancel}
            </Button>
            <PendingButton type="button" compact pending={pending} onClick={confirm}>
              {setMainDialog.confirm}
            </PendingButton>
          </>
        }
      />

      <AppDialog

        icon={<BanIcon />}

        iconTone="destructive"

        closeLabel={labels.close}
        open={open("deactivate")}
        onOpenChange={(open) => !open && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(deactivateDialog.title, { branch_name: name })}
        description={deactivateDialog.text}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {deactivateDialog.keep}
            </Button>
            <PendingButton type="button" compact variant="destructive" pending={pending} disabled={!state.understood} onClick={confirm}>
              {deactivateDialog.confirm}
            </PendingButton>
          </>
        }
      >
        <ul className="flex flex-col gap-3">
          <li className="flex gap-3">
            <span aria-hidden="true" className={iconTile}>
              <HistoryIcon />
            </span>
            <Point title={deactivateDialog.historyTitle}>{deactivateDialog.historyText}</Point>
          </li>
          <li className="flex gap-3">
            <span aria-hidden="true" className={iconTile}>
              <BanIcon />
            </span>
            <Point title={deactivateDialog.noNewTitle}>{deactivateDialog.noNewText}</Point>
          </li>
        </ul>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox checked={state.understood} onCheckedChange={(checked) => setUnderstood(checked === true)} disabled={pending} className="mt-0.5" />
          <span>{fill(deactivateDialog.understand, { branch_name: name })}</span>
        </label>
      </AppDialog>

      <AppDialog

        icon={<ShieldAlertIcon />}

        iconTone="warning"

        closeLabel={labels.close}
        open={open("protected")}
        onOpenChange={(open) => !open && close()}
        finalFocus={finalFocus}
        title={mainProtectedDialog.title}
        description={fill(mainProtectedDialog.text, { branch_name: name })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={close}>
              {mainProtectedDialog.close}
            </Button>
            <Link href="/branches" className={cn(buttonVariants(), "h-10 px-4")} onClick={close}>
              {mainProtectedDialog.choose}
            </Link>
          </>
        }
      />

      <AppDialog

        icon={<UsersIcon />}

        iconTone="warning"

        closeLabel={labels.close}
        open={open("has_managers")}
        onOpenChange={(open) => !open && close()}
        finalFocus={finalFocus}
        title={fill(hasManagersDialog.title, { branch_name: name })}
        description={hasManagersDialog.text}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={close}>
              {hasManagersDialog.close}
            </Button>
            <Link href={`/branches/managers?branch=${encodeURIComponent(branch.branch_id)}`} className={cn(buttonVariants(), "h-10 px-4")} onClick={close}>
              <UsersIcon aria-hidden="true" />
              {hasManagersDialog.viewManagers}
            </Link>
          </>
        }
      />

      <AppDialog

        icon={<RotateCcwIcon />}

        closeLabel={labels.close}
        open={open("reactivate")}
        onOpenChange={(open) => !open && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(reactivateDialog.title, { branch_name: name })}
        description={fill(reactivateDialog.text, { branch_name: name })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {reactivateDialog.cancel}
            </Button>
            <PendingButton type="button" compact pending={pending} onClick={confirm}>
              <RotateCcwIcon aria-hidden="true" />
              {reactivateDialog.confirm}
            </PendingButton>
          </>
        }
      >
        <ul className="flex flex-col gap-3">
          <li>
            <Point title={reactivateDialog.historyTitle}>{reactivateDialog.historyText}</Point>
          </li>
          <li>
            <Point title={reactivateDialog.allowedTitle}>{reactivateDialog.allowedText}</Point>
          </li>
          {hasManager ? null : (
            <li>
              <Point title={reactivateDialog.noManagerTitle}>{reactivateDialog.noManagerText}</Point>
            </li>
          )}
        </ul>
      </AppDialog>
    </>
  );
}
