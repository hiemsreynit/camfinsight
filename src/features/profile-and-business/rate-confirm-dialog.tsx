"use client";

import { CoinsIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { labels, rateConfirm } from "./content";

export function RateConfirmDialog({ open, pending, onCancel, onConfirm }: { open: boolean; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <AppDialog
      icon={<CoinsIcon />}
      open={open}
      onOpenChange={(next) => !next && onCancel()}
      pending={pending}
      closeLabel={labels.close}
      title={rateConfirm.title}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onCancel}>
            {rateConfirm.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={onConfirm}>
            {rateConfirm.save}
          </PendingButton>
        </>
      }
    />
  );
}
