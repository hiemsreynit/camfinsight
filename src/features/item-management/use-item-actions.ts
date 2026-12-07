"use client";

import { notify } from "@/components/shared/toaster";
import { useState } from "react";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { toasts } from "./content";
import { changeItemStatusAction } from "./actions";
import { useItemRows } from "./item-rows-provider";
import type { ItemAction } from "./item-row";

export type ItemDialogState = {
  item_id: string;
  /** The control that opened it: focus returns there on close */
  opener: HTMLElement | null;
} | null;

export function useItemActions() {
  const { rows, reload } = useItemRows();
  const [state, setState] = useTransientDialog<ItemDialogState>(null);
  const [pending, setPending] = useState(false);
  const item = state ? rows.items.find((row) => row.item_id === state.item_id) : undefined;

  function request(action: ItemAction, target: { item_id: string }, opener: HTMLElement | null) {
    if (action === "activate") {
      setPending(true);
      void changeItemStatusAction(target.item_id, "ACTIVATE").then(async (res) => {
        setPending(false);
        if (!res.ok) {
          notify({ title: "The item couldn't be activated", text: res.message, tone: "error" });
          return;
        }
        await reload();
        notify({ title: toasts.itemActivated.title });
      });
      return;
    }
    setState({ item_id: target.item_id, opener });
  }

  /** A close request is ignored while the action waits */
  function close() {
    if (!pending) setState(null);
  }

  function confirm() {
    if (!state) return;
    const { item_id } = state;
    setPending(true);
    void changeItemStatusAction(item_id, "DEACTIVATE").then(async (res) => {
      setPending(false);
      if (!res.ok) {
        notify({ title: "The item couldn't be deactivated", text: res.message, tone: "error" });
        return;
      }
      await reload();
      notify({ title: toasts.itemDeactivated.title });
      setState(null);
    });
  }

  return { state, item, pending, request, close, confirm };
}

export type ItemActionsController = ReturnType<typeof useItemActions>;
