"use client";

import { SendIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { fill, labels, messages, reviewPage } from "./content";

export function SendDialog({
  open,
  pending,
  email,
  branchName,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  email: string;
  branchName: string;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AppDialog
      icon={<SendIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
      pending={pending}
      title={reviewPage.send}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={onConfirm}>
            {reviewPage.send}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">{reviewPage.sendByEmail}</span>
          <span className="text-sm text-muted-foreground wrap-anywhere" data-slot="send-to">
            {fill(reviewPage.sendingTo, { email })}
          </span>
        </div>
        <p className="text-sm text-muted-foreground" data-slot="send-lock-note">
          {fill(messages.sendingLocks, { branch_name: branchName })}
        </p>
        {error ? (
          <p role="alert" data-tone="error" className="text-sm text-destructive" data-slot="send-error">
            {error}
          </p>
        ) : null}
      </div>
    </AppDialog>
  );
}
