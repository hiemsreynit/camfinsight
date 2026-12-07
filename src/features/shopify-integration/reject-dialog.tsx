"use client";

import { CircleXIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { labels, rejectDialog } from "./content";

export type RejectState = { record_id: string; opener: HTMLElement | null } | null;

export function RejectDialog({ state, pending, onClose, onConfirm }: { state: RejectState; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const [last, setLast] = useState(state);
  if (state && state !== last) setLast(state);
  const shown = state ?? last;
  if (!shown) return null;
  const { opener } = shown;
  return (
    <AppDialog
      icon={<CircleXIcon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={state !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      finalFocus={() => {
        if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
        return Array.from(document.querySelectorAll<HTMLElement>("h2")).find((heading) => heading.offsetParent !== null) ?? true;
      }}
      title={rejectDialog.title}
      description={rejectDialog.text}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {rejectDialog.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={onConfirm}>
            {rejectDialog.confirm}
          </PendingButton>
        </>
      }
    />
  );
}
