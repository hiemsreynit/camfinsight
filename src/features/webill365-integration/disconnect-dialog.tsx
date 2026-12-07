"use client";

import { UnplugIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { disconnectDialog, labels } from "./content";

export type DisconnectState = { opener: HTMLElement | null } | null;

export function DisconnectDialog({ state, pending, onClose, onConfirm }: { state: DisconnectState; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  return (
    <AppDialog
      icon={<UnplugIcon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      finalFocus={() => {
        const opener = shown.opener;
        if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
        return document.querySelector<HTMLElement>('[data-screen="webill365"] h2') ?? true;
      }}
      title={disconnectDialog.title}
      description={disconnectDialog.text}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {disconnectDialog.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={onConfirm}>
            {disconnectDialog.confirm}
          </PendingButton>
        </>
      }
    />
  );
}
