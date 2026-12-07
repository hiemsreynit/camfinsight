"use client";

import { openInvoiceCount } from "./figures";
import { useSalesRows } from "./sales-rows-provider";
import { useViewer } from "./use-viewer";

export function OpenInvoiceCount() {
  const { rows, ready } = useSalesRows();
  const viewer = useViewer(null);
  // Not "0" while the invoices are still loading
  if (!viewer.ready || !ready) return null;
  return (
    <span data-slot="open-invoice-count" className="rounded-md bg-card px-1.5 py-0.5 font-numeric text-xs tabular-nums text-muted-foreground">
      {openInvoiceCount(rows, viewer.scope.branch_id)}
    </span>
  );
}
