"use client";

import { useState } from "react";
import { notify } from "@/components/shared/toaster";
import { usePending } from "@/lib/use-pending";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { messages } from "./content";
import { useSalesRows } from "./sales-rows-provider";
import { deleteCustomerAction, setCustomerStatusAction } from "./actions";

export type CustomerActionState = {
  kind: "deactivate" | "delete" | "blocked";
  customer_id: string;
  /** The control that opened it: focus returns there on close */
  opener: HTMLElement | null;
} | null;

/** `onDeleted` runs after a delete that worked: the details page goes back to the list */
export function useCustomerActions({ onDeleted }: { onDeleted?: () => void } = {}) {
  const { rows, reload, update } = useSalesRows();
  // Changed in the rows at once: the reload keeps rows the list doesn't return, so it can't be relied on to drop or change them
  const setActive = (customer_id: string, is_active: boolean) =>
    update((r) => ({ ...r, customers: r.customers.map((row) => (row.customer_id === customer_id ? { ...row, is_active } : row)) }));
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useTransientDialog<CustomerActionState>(null);
  const { pending, run } = usePending(0);
  const customer = state ? rows.customers.find((row) => row.customer_id === state.customer_id) : undefined;

  function request(action: "activate" | "deactivate" | "delete", customer_id: string, opener: HTMLElement | null) {
    setError(null);
    if (action === "activate") {
      run(async () => {
        const result = await setCustomerStatusAction(customer_id, true);
        if (!result.ok) { setError(result.message); return; }
        setActive(customer_id, true);
        await reload();
        notify({ title: messages.customerActivated });
      });
      return;
    }
    setState({ kind: action, customer_id, opener });
  }

  /** A close request is ignored while the action waits */
  function close() {
    if (!pending) setState(null);
  }

  function confirmDeactivate() {
    if (!state) return;
    const { customer_id } = state;
    run(async () => {
      const result = await setCustomerStatusAction(customer_id, false);
      if (!result.ok) { setError(result.message); return; }
      setActive(customer_id, false);
      await reload();
      setState(null);
    });
  }

  function confirmDelete() {
    if (!state) return;
    const { customer_id, opener } = state;
    run(async () => {
      const res = await deleteCustomerAction(customer_id);
      if (!res.ok && (res.code === "CUSTOMER_HAS_INVOICES" || res.code === "CONFLICT")) {
        setState({ kind: "blocked", customer_id, opener });
        return;
      }
      if (!res.ok) {
        setError(res.message);
        return;
      }
      update((r) => ({ ...r, customers: r.customers.filter((row) => row.customer_id !== customer_id) }));
      await reload();
      notify({ title: messages.customerDeleted });
      setState(null);
      onDeleted?.();
    });
  }

  function deactivateInstead() {
    if (!state) return;
    const { customer_id } = state;
    run(async () => {
      const result = await setCustomerStatusAction(customer_id, false);
      if (!result.ok) { setError(result.message); return; }
      setActive(customer_id, false);
      await reload();
      setState(null);
    });
  }

  return { state, customer, pending, error, request, close, confirmDeactivate, confirmDelete, deactivateInstead };
}

export type CustomerActionsController = ReturnType<typeof useCustomerActions>;
