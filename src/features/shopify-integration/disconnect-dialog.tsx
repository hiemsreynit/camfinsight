"use client";

import { UnplugIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { disconnectDialog, labels } from "./content";

export type DisconnectState = { integration_id: string; shop_domain: string; opener: HTMLElement | null } | null;

export function DisconnectDialog({ state, pending, onClose, onConfirm }: { state: DisconnectState; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  const { integration_id, opener } = shown;
  return (
    <AppDialog
      icon={<UnplugIcon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      finalFocus={() => {
        if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
        return Array.from(document.querySelectorAll<HTMLElement>(`[data-row="${integration_id}"] h3`)).find((heading) => heading.offsetParent !== null) ?? true;
      }}
      title={disconnectDialog.title}
      description={shown.shop_domain}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {disconnectDialog.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={onConfirm} className="bg-destructive text-white hover:bg-destructive/90">
            {disconnectDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <p className="font-medium">{disconnectDialog.text}</p>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 text-muted-foreground">
          {disconnectDialog.stops.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="rounded-lg bg-muted/60 p-3">{disconnectDialog.kept} {disconnectDialog.again}</p>
      </div>
    </AppDialog>
  );
}
