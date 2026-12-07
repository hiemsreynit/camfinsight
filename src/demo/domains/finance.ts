import "server-only";

import type { Router } from "../core/router";
import { registerAi } from "./finance/ai";
import { registerBills } from "./finance/bills";
import { registerReceipts } from "./finance/receipts";

/** Bills, supplier payments, receipts and the AI readings of their documents (finance-service and ai-service). */

export { ACCOUNT, ACCOUNTS, balanceOf, financeState, totalOf } from "./finance/state";
export type { BillPaymentRec, BillRec, FinanceState, ReceiptRec } from "./finance/state";
export { billStatus } from "./finance/bills";

export function register(r: Router) {
  registerBills(r);
  registerReceipts(r);
  registerAi(r);
}
