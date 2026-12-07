"use client";

import { useTransientDialog } from "@/lib/use-transient-dialog";

export type ReverseState = { sale_id: string; opener: HTMLElement | null } | null;

export function useReverseSale() {
  const [state, setState] = useTransientDialog<ReverseState>(null);
  return {
    state,
    request: (sale_id: string, opener: HTMLElement | null) => setState({ sale_id, opener }),
    close: () => setState(null),
  };
}

export type ReverseController = ReturnType<typeof useReverseSale>;
