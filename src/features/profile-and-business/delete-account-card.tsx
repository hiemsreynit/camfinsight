"use client";

import { Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useCurrentUser, useShellBusiness } from "@/components/layout/use-current-user";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import type { ManagerSummary, PendingOwnershipTransfer } from "@/lib/api/business";
import { fill } from "@/lib/fill";
import { cancelOwnershipTransferAction, getDeleteSecurityContextAction } from "@/lib/session/actions";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { authMessages, deleteBlock, toasts } from "./content";
import { DeleteDialog, type DeleteDialogState } from "./delete-dialog";
import { FormNotice } from "./form-notice";

export function DeleteAccountCard() {
  const user = useCurrentUser();
  const shellBusiness = useShellBusiness();
  const [businessName, setBusinessName] = useState(shellBusiness.business_name);
  const [pendingTransfer, setPendingTransfer] = useState<PendingOwnershipTransfer | null>(null);
  const [managers, setManagers] = useState<ManagerSummary[]>([]);
  const [dialog, setDialog] = useTransientDialog<DeleteDialogState>(null);
  const [openings, setOpenings] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getDeleteSecurityContextAction().then((res) => {
      if (!active || !res.ok) return;
      setBusinessName(res.data.business.business_name);
      setPendingTransfer(res.data.pendingTransfer?.to?.user_id ? res.data.pendingTransfer : null);
      setManagers(res.data.managers ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  async function cancelTransfer() {
    setPending(true);
    setError(null);
    try {
      const res = await cancelOwnershipTransferAction();
      if (!res.ok) {
        setError(authMessages.INTERNAL_ERROR);
        return;
      }
      setPendingTransfer(null);
      notify({ title: toasts.transferCancelled });
    } finally {
      setPending(false);
    }
  }

  return (
    <section data-block="delete" className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-card p-5">
      {error ? <FormNotice tone="error">{error}</FormNotice> : null}
      <div className="flex flex-wrap items-center gap-4">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
          <TriangleAlertIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 basis-56 flex-col">
          <h3 className="text-base font-semibold">{deleteBlock.title}</h3>
          <p className="text-sm text-muted-foreground">{fill(deleteBlock.text, { business_name: businessName })}</p>
        </div>
        <Button
          type="button"
          variant="destructive"
          className="h-10 px-4"
          onClick={(event) => {
            setOpenings((count) => count + 1);
            setDialog({ opener: event.currentTarget });
          }}
        >
          <Trash2Icon aria-hidden="true" />
          {deleteBlock.button}
        </Button>
      </div>
      {pendingTransfer?.to?.user_name ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3">
          <p data-transfer="pending" className="text-sm font-medium">
            {fill(deleteBlock.pending, { manager: pendingTransfer.to.user_name })}
          </p>
          <PendingButton type="button" compact variant="outline" pending={pending} onClick={() => void cancelTransfer()}>
            {deleteBlock.cancelTransfer}
          </PendingButton>
        </div>
      ) : null}
      <DeleteDialog
        key={openings}
        state={dialog}
        businessName={businessName}
        ownerEmail={user?.email ?? ""}
        managers={managers}
        onClose={() => setDialog(null)}
        onTransferStarted={(transferData) => setPendingTransfer(transferData)}
      />
    </section>
  );
}
