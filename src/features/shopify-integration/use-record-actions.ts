"use client";

import { useRef, useState } from "react";
import { notify } from "@/components/shared/toaster";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { ShopifyOrderRecord } from "@/lib/types/integrations";
import { recordAction } from "./actions";
import { toasts } from "./content";
import { replaceRecord } from "./integration-rows";
import { useIntegrationRows } from "./integration-rows-provider";
import type { RejectState } from "./reject-dialog";
import { linkNeedsRetry, type RecordAction } from "./rules";

export type LinkState = { key: number; record_id: string; opener: HTMLElement | null } | null;

export function useRecordActions({ onDone }: { onDone: () => void }) {
  const { update, refresh } = useIntegrationRows();
  const [calling, setCalling] = useState(false);
  const pending = calling;
  const [current, setCurrent] = useState<{ record_id: string; action: RecordAction } | null>(null);
  const [dialog, setDialog] = useTransientDialog<RejectState>(null);
  const [link, setLink] = useTransientDialog<LinkState>(null);
  const requests = useRef(0);

  async function ask(record_id: string, action: Exclude<RecordAction, "link">, done?: () => void) {
    setCurrent({ record_id, action });
    setCalling(true);
    const answer = await recordAction(record_id, action);
    setCalling(false);
    setCurrent(null);
    setDialog(null);
    if (answer.ok) {
      update((rows) => replaceRecord(rows, answer.data));
      if (action === "retry" && answer.data.status === "POSTED") notify({ title: toasts.retried.title });
      done?.();
    } else {
      notify({ title: answer.message, tone: "error" });
    }
    await refresh();
    onDone();
  }

  async function askLinkFirst(record_id: string, open: () => void) {
    setCurrent({ record_id, action: "link" });
    setCalling(true);
    const answer = await recordAction(record_id, "retry");
    setCalling(false);
    setCurrent(null);
    if (!answer.ok) {
      notify({ title: answer.message, tone: "error" });
      await refresh();
      onDone();
      return;
    }
    update((rows) => replaceRecord(rows, answer.data));
    if (answer.data.status === "POSTED") {
      notify({ title: toasts.retried.title });
      await refresh();
      onDone();
      return;
    }
    if (answer.data.status === "NEEDS_ATTENTION" && answer.data.problem_code === "UNMATCHED_SKU" && !linkNeedsRetry(answer.data)) open();
    await refresh();
  }

  return {
    /** Every row's buttons are held while one action waits */
    busy: pending,
    /** The button that waits, so it alone shows the spinner */
    isPending: (record_id: string, action: RecordAction) => pending && current?.record_id === record_id && current.action === action,
    retry: (record_id: string) => void ask(record_id, "retry"),
    link: (record: ShopifyOrderRecord, opener: HTMLElement) => {
      const record_id = record.shopify_order_record_id;
      const open = () => setLink({ key: ++requests.current, record_id, opener });
      if (!linkNeedsRetry(record)) {
        open();
        return;
      }
      void askLinkFirst(record_id, open);
    },
    linkState: link,
    closeLink: () => setLink(null),
    handle: (record_id: string) =>
      void ask(record_id, "handle", () => notify({ title: toasts.handled.title })),
    dialog,
    askReject: (record_id: string, opener: HTMLElement) => setDialog({ record_id, opener }),
    closeDialog: () => setDialog(null),
    confirmReject: () => {
      if (!dialog) return;
      const { record_id } = dialog;
      void ask(record_id, "reject");
    },
  };
}
