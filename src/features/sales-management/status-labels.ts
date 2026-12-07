import type { StatusTone } from "@/components/shared/status-badge";
import type { Invoice, InvoiceStatus } from "@/lib/types/invoices";
import { statusLabels } from "./content";
import { shownStatus, TODAY } from "./rules";

export const statusTone: Record<InvoiceStatus, StatusTone> = {
  DRAFT: "neutral",
  SENT: "info",
  PARTIALLY_PAID: "warning",
  OVERDUE: "danger",
  PAID: "success",
  OVERPAID: "warning",
  CANCELLED: "neutral",
};

export const statusLabel: Record<InvoiceStatus, string> = {
  DRAFT: statusLabels.DRAFT,
  SENT: statusLabels.SENT,
  PARTIALLY_PAID: statusLabels.PARTIALLY_PAID,
  OVERDUE: statusLabels.OVERDUE,
  PAID: statusLabels.PAID,
  OVERPAID: statusLabels.OVERPAID,
  CANCELLED: statusLabels.CANCELLED,
};

export const STATUS_TABS: readonly InvoiceStatus[] = ["DRAFT", "SENT", "PARTIALLY_PAID", "OVERDUE", "PAID", "OVERPAID", "CANCELLED"];

export type InvoiceActions = {
  edit: boolean;
  reviewAndSend: boolean;
  deleteDraft: boolean;
  recordPayment: boolean;
  cancel: boolean;
  lockedNote: boolean;
};

const none: InvoiceActions = { edit: false, reviewAndSend: false, deleteDraft: false, recordPayment: false, cancel: false, lockedNote: false };

export function actionsFor(invoice: Pick<Invoice, "status" | "due_date" | "amount_paid">, today: string = TODAY): InvoiceActions {
  switch (shownStatus(invoice, today)) {
    case "DRAFT":
      return { ...none, edit: true, reviewAndSend: true, deleteDraft: true };
    case "SENT":
    case "OVERDUE":
    case "PARTIALLY_PAID":
      return { ...none, recordPayment: true, cancel: (invoice.status === "SENT" || invoice.status === "OVERDUE") && invoice.amount_paid === 0, lockedNote: true };
    case "PAID":
    case "OVERPAID":
    case "CANCELLED":
      return { ...none, lockedNote: true };
  }
}
