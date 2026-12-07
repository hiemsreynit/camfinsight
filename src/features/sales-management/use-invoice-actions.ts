"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { notify } from "@/components/shared/toaster";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { messages } from "./content";
import { useSalesRows } from "./sales-rows-provider";
import { useItemRows } from "@/features/item-management/item-rows-provider";
import { cancelInvoiceAction, deleteInvoiceAction } from "./actions";
import type { Invoice } from "@/lib/types/invoices";

export type InvoiceDialogKind = "cancel" | "delete";
export type InvoiceDialogState = { kind: InvoiceDialogKind; opener: HTMLElement | null } | null;

export function useInvoiceActions({ invoice, onGone }: { invoice: Invoice; onGone: () => void }) {
  const router = useRouter();
  const { reload, update } = useSalesRows();
  const { reload: reloadItems } = useItemRows();
  const [state, setState] = useTransientDialog<InvoiceDialogState>(null);
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const { pending, run } = usePending(0);

  function open(kind: InvoiceDialogKind, opener: HTMLElement | null) {
    setError(null);
    setReasonError(null);
    setState({ kind, opener });
  }

  /** A close request is ignored while the action waits */
  function close() {
    if (!pending) setState(null);
  }

  function cancel(reason: string, user_id: string) {
    void user_id;
    setError(null);
    if (reason.trim() === "") {
      setReasonError(messages.cancelReasonRequired);
      return;
    }
    setReasonError(null);
    run(async () => {
      const result = await cancelInvoiceAction(invoice.invoice_id, { reason: reason.trim() });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      await reload();
      await reloadItems();
      notify({ title: messages.invoiceCancelled });
      setState(null);
    });
  }

  function remove() {
    setError(null);
    run(async () => {
      const result = await deleteInvoiceAction(invoice.invoice_id);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // Out of the rows at once: the reload keeps rows the list doesn't have (a new invoice), so it would keep this one
      const gone = invoice.invoice_id;
      update((rows) => ({
        ...rows,
        invoices: rows.invoices.filter((row) => row.invoice_id !== gone),
        invoice_items: rows.invoice_items.filter((line) => line.invoice_id !== gone),
      }));
      await reload();
      notify({ title: messages.draftDeleted });
      setState(null);
      onGone();
      router.push("/sales/invoices");
    });
  }

  return { state, error, reasonError, pending, open, close, cancel, remove };
}

export type InvoiceActionsController = ReturnType<typeof useInvoiceActions>;
