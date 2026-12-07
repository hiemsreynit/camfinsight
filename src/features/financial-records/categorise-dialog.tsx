"use client";

import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { CategorisingDialog } from "./post-transaction-dialog";

export function CategoriseDialog(props: { reconciliation_id: string; line: StatementLine; account: FinancialAccount; file: string; onClose: () => void }) {
  return <CategorisingDialog mode="categorise" {...props} />;
}
