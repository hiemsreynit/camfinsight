import type { FinanceRows } from "@/lib/finance-rows";
import type { AccountType, Currency } from "@/lib/types/financial-accounts";

export type Total = { count: number; total: number };

export type CompareRange = "october" | "last-3-months" | "year-to-date";

export const CURRENT_PERIOD_LABEL = "Current Period";

export const COMPARE_RANGES: readonly CompareRange[] = ["october", "last-3-months", "year-to-date"];
export const RANGE_PARAM = "range";

export const compareRangeOf = (value: string | null | undefined): CompareRange =>
  COMPARE_RANGES.find((range) => range === value) ?? "october";

export type DailyPoint = { date: string; revenue: number; expenses: number; net_profit: number };
export const maskOf = (last4: string | null | undefined) => (last4 ? `•••• ${last4}` : undefined);

export type AccountEntry = { account_name: string; account_type: AccountType; mask?: string; balances: { currency: Currency; amount: number }[] };

export function accountEntries(finance: FinanceRows, branch_id: string): AccountEntry[] {
  const entries: AccountEntry[] = [];
  for (const row of finance.accounts) {
    if (row.is_business_wide || !row.is_active || row.branch_id !== branch_id) continue;
    const found = entries.find((entry) => entry.account_name === row.account_name);
    const balance = { currency: row.currency, amount: row.current_balance };
    if (found) found.balances.push(balance);
    else entries.push({ account_name: row.account_name, account_type: row.account_type, mask: maskOf(row.account_number_last4), balances: [balance] });
  }
  return entries;
}
