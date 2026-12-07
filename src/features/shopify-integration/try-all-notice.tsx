"use client";

import { InfoIcon } from "lucide-react";
import { useState } from "react";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { retryUnmatchedAction } from "./actions";
import { fill, tryAll } from "./content";
import { useIntegrationRows } from "./integration-rows-provider";

export type TryAllState = { integration_id: string; count: number } | null;

/** `always`: the bar the tab keeps for its orders, not the one that follows a link */
export function TryAllNotice({ state, onDone, always = false }: { state: NonNullable<TryAllState>; onDone: () => void; always?: boolean }) {
  const { refresh } = useIntegrationRows();
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const { integration_id, count } = state;

  const toastOf = ({ posted, waiting }: { posted: number; waiting: number }) =>
    fill(tryAll.toast, { posted, waiting, recorded: tryAll.recorded[posted === 1 ? 0 : 1], need: tryAll.need[waiting === 1 ? 0 : 1] });

  async function tryWithService() {
    setCalling(true);
    const answer = await retryUnmatchedAction(integration_id);
    setCalling(false);
    if (answer.ok) {
      notify({ title: toastOf(answer.data) });
    } else {
      notify({ title: answer.message, tone: "error" });
    }
    // The orders that posted have left the list: the cards' counts are read again, and the page of orders follows the count
    await refresh();
    if (answer.ok) onDone();
  }

  function tryThemAll() {
    void tryWithService();
  }

  return (
    <div data-slot="try-all" role="status" className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-start gap-2 text-sm wrap-anywhere">
        <InfoIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
        {always ? tryAll.always : count === 1 ? tryAll.noticeOne : fill(tryAll.notice, { count })}
      </p>
      <PendingButton type="button" compact variant="outline" pending={pending} onClick={tryThemAll}>
        {always ? tryAll.buttonAll : tryAll.button}
      </PendingButton>
    </div>
  );
}
