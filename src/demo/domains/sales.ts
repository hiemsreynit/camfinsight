import "server-only";

import type { Router } from "../core/router";
import { registerCustomers } from "./sales/customers";
import { registerInvoices } from "./sales/invoices";
import { registerRecords } from "./sales/records";
import { registerVoice } from "./sales/voice";

/** Sales-service: walk-in sales, item sales, invoices and their payments, customers; and voice-to-invoice (AI service). */

export { ACCOUNT as SALES_ACCOUNT, salesState, statusOf as invoiceStatusOf, paidOf as invoicePaidOf } from "./sales/state";
export type { DemoChangeLog, DemoInvoice, DemoInvoiceLine, DemoPayment, DemoSale, DemoSaleLine, SalesState } from "./sales/state";

export function register(r: Router) {
  registerInvoices(r);
  registerRecords(r);
  registerCustomers(r);
  registerVoice(r);
}
