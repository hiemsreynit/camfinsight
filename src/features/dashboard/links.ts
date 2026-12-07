import type { AttentionRow } from "./figures";

export const links = {
  invoices: "/sales/invoices",
  bills: "/financial-records/bills",
  transactions: "/financial-records/transactions",
  reconciliation: "/financial-records/reconciliation",
} as const;

export const attentionHref = (row: AttentionRow): string => (row.kind === "overdue_bill" ? links.bills : links.invoices);
