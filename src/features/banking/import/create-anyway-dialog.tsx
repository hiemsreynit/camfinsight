"use client";

import { FilePlusIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { common, flow, m } from "../content";

export function CreateAnywayDialog({ open, pending, onCancel, onConfirm }: { open: boolean; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <AppDialog
      icon={<FilePlusIcon />}
      open={open}
      onOpenChange={(next) => !next && onCancel()}
      pending={pending}
      closeLabel={common.close}
      title={flow.createRecord}
      description={m.M79}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onCancel}>
            {m.M79Cancel}
          </Button>
          <PendingButton compact type="button" pending={pending} onClick={onConfirm}>
            {m.M79Confirm}
          </PendingButton>
        </>
      }
    />
  );
}
