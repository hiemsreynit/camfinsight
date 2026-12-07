"use client";

import { useState } from "react";
import { BanIcon, HistoryIcon, MailXIcon, UserMinusIcon, UserXIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { branchManagerOf } from "@/lib/branch-helpers";
import { AppDialog, Point } from "@/components/shared/app-dialog";
import { fill, labels, managerDialogs } from "./content";
import type { ManagerActionsController } from "./use-manager-actions";
import { WarningNotice } from "@/components/shared/warning-notice";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

const iconTile = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4";

export function ManagerDialogs({ controller }: { controller: ManagerActionsController }) {
  const { rows } = useBusinessRows();
  const { pending, close, confirm } = controller;
  // The dialogs stay mounted when they close, with what they last showed, so base-ui can return focus
  const [last, setLast] = useState(controller.state);
  const [holds, setHolds] = useState(false);
  if (controller.state && controller.state !== last) {
    setLast(controller.state);
    const opened = rows.managers.find((r) => r.user.user_id === controller.state?.user_id);
    setHolds(opened !== undefined && branchManagerOf(rows.managers, opened.user.branch_id ?? "")?.user.user_id === opened.user.user_id);
  }
  const state = controller.state ?? last;
  const open = (kind: string) => controller.state?.kind === kind;
  const row = state ? rows.managers.find((r) => r.user.user_id === state.user_id) : undefined;
  if (!state || !row) return null;

  const user_name = row.user.user_name;
  const branch = rows.branches.find((b) => b.branch_id === row.user.branch_id);
  const finalFocus = finalFocusOf(state.opener);

  const footer = (confirmLabel: string, dismissLabel: string) => (
    <>
      <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
        {dismissLabel}
      </Button>
      <PendingButton type="button" compact variant="destructive" pending={pending} onClick={confirm}>
        {confirmLabel}
      </PendingButton>
    </>
  );

  return (
    <>
      <AppDialog
        icon={<UserXIcon />}
        iconTone="destructive"
        closeLabel={labels.close}
        open={open("deactivate")}
        onOpenChange={(next) => !next && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(managerDialogs.deactivateTitle, { user_name })}
        description={managerDialogs.deactivateText}
        footer={footer(managerDialogs.deactivateConfirm, managerDialogs.cancel)}
      >
        <ul className="flex flex-col gap-3">
          <li className="flex gap-3">
            <span aria-hidden="true" className={iconTile}>
              <HistoryIcon />
            </span>
            <Point title={managerDialogs.historyTitle}>{fill(managerDialogs.historyText, { user_name })}</Point>
          </li>
          <li className="flex gap-3">
            <span aria-hidden="true" className={iconTile}>
              <BanIcon />
            </span>
            <Point title={managerDialogs.blockedTitle}>{fill(managerDialogs.blockedText, { user_name })}</Point>
          </li>
          {branch ? (
            <li>
              <Point title={fill(managerDialogs.noManagerTitle, { branch_name: branch.branch_name })}>
                {fill(managerDialogs.noManagerText, { branch_name: branch.branch_name })}
              </Point>
            </li>
          ) : null}
        </ul>
      </AppDialog>

      <AppDialog

        icon={<UserMinusIcon />}

        iconTone="destructive"

        closeLabel={labels.close}
        open={open("remove")}
        onOpenChange={(next) => !next && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(managerDialogs.remove, { user_name })}
        footer={footer(managerDialogs.removeConfirm, managerDialogs.cancel)}
      >
        {holds && branch ? <WarningNotice><p className="text-sm">{fill(managerDialogs.noManagerNotice, { branch_name: branch.branch_name })}</p></WarningNotice> : null}
      </AppDialog>

      <AppDialog

        icon={<MailXIcon />}

        iconTone="destructive"

        closeLabel={labels.close}
        open={open("cancel_invite")}
        onOpenChange={(next) => !next && close()}
        pending={pending}
        finalFocus={finalFocus}
        title={fill(managerDialogs.cancelInvitation, { user_name })}
        footer={footer(managerDialogs.cancelInvitationConfirm, managerDialogs.keepInvitation)}
      >
        {holds && branch ? <WarningNotice><p className="text-sm">{fill(managerDialogs.noManagerNotice, { branch_name: branch.branch_name })}</p></WarningNotice> : null}
      </AppDialog>
    </>
  );
}
