"use client";

import { useTransientDialog } from "@/lib/use-transient-dialog";

export type CustomerDialogState = { customer_id: string | null; opener: HTMLElement | null } | null;

export function useCustomerDialog() {
  const [state, setState] = useTransientDialog<CustomerDialogState>(null);
  return {
    state,
    openAdd: (opener: HTMLElement | null) => setState({ customer_id: null, opener }),
    openEdit: (customer_id: string, opener: HTMLElement | null) => setState({ customer_id, opener }),
    close: () => setState(null),
  };
}

export type CustomerDialogController = ReturnType<typeof useCustomerDialog>;
