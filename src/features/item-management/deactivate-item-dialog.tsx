"use client";

import { useState } from "react";
import { BanIcon, HistoryIcon } from "lucide-react";
import { AppDialog, Point } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { deactivateDialog, fill, labels } from "./content";
import { useItemRows } from "./item-rows-provider";
import type { ItemActionsController } from "./use-item-actions";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

const iconTile = "flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-4";

export function DeactivateItemDialog({ controller }: { controller: ItemActionsController }) {
  const { rows } = useItemRows();
  const { pending, close, confirm } = controller;
  const [last, setLast] = useState(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const state = controller.state ?? last;
  const item = state ? rows.items.find((row) => row.item_id === state.item_id) : undefined;
  if (!state || !item) return null;
  return (
    <AppDialog
      icon={<BanIcon />}
      iconTone="destructive"
      closeLabel={labels.close}
      open={controller.state !== null}
      onOpenChange={(open) => !open && close()}
      pending={pending}
      finalFocus={finalFocusOf(state.opener)}
      title={fill(deactivateDialog.title, { item_name: item.item_name })}
      description={deactivateDialog.text}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {deactivateDialog.keep}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={confirm}>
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
    </AppDialog>
  );
}
