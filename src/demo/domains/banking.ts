import "server-only";

import type { Router } from "../core/router";
import { registerAi } from "./banking/ai";
import { registerCategories } from "./banking/categories";
import { registerLedger } from "./banking/ledger";
import { registerReconciliations } from "./banking/reconciliations";
import { registerStatements } from "./banking/statements";

/** Banking (finance-service): accounts, transactions, statements, reconciliations, categories and rules. */

export { ACCOUNT, bankingState, bookBalance } from "./banking/state";
export type { BankAccount, BankTransaction, BankingState, CategoryRule, Reconciliation, StatementImport, StatementLine } from "./banking/state";
export { recordTransaction, type NewTransaction } from "./banking/views";

export function register(r: Router) {
  registerLedger(r);
  registerStatements(r);
  registerReconciliations(r);
  registerCategories(r);
  registerAi(r);
}
