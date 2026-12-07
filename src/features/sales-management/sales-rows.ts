import type { ChangeLog } from "@/lib/types/audit-log";
import type { Customer } from "@/lib/types/customers";
import type { Invoice, InvoiceItem } from "@/lib/types/invoices";
import type { Payment } from "@/lib/types/payments";

/** API-backed rows consumed by sales views. */
export type SalesRows = {
  customers: Customer[];
  invoices: Invoice[];
  invoice_items: InvoiceItem[];
  payments: Payment[];
  change_logs: ChangeLog[];
};
