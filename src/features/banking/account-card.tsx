"use client";

import Link from "next/link";
import { AccountMenu } from "./account-actions";
import { AccountLogo, BalanceLines, BranchLine, ReconciliationBadge, Truncated } from "./banking-ui";
import { accountsPage, accountTypes, fill } from "./content";
import type { AccountDto } from "./banking-service";

export function typeLine(account: AccountDto): string {
  return account.account_type === "CASH_TILL" ? accountsPage.tillTypeLine : account.account_number_last4 ? fill(accountsPage.typeLine, { type: accountTypes[account.account_type], last4: account.account_number_last4 }) : accountTypes[account.account_type];
}

export function AccountCard({ account, owner, rate }: { account: AccountDto; owner: boolean; rate: number | null }) {
  return (
    <div data-row={account.financial_account_id} data-slot="account-card" className="group relative flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-5 transition-shadow focus-within:ring-3 focus-within:ring-ring/50 hover:shadow-md motion-reduce:transition-none">
      <Link href={`/banking/accounts/${account.financial_account_id}`} aria-label={account.account_name} title={account.account_name} className="absolute inset-0 rounded-xl outline-none" />
      <div className="pointer-events-none relative flex items-start gap-3">
        <AccountLogo account={account} className={account.is_active ? undefined : "opacity-50"} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Truncated text={account.account_name} className="font-medium" />
          <span className="truncate text-xs text-muted-foreground">{typeLine(account)}</span>
        </div>
        <div className="pointer-events-auto -mt-2 -mr-2">
          <AccountMenu account={account} />
        </div>
      </div>
      <div className="pointer-events-none relative">
        <BalanceLines account={account} rate={rate} />
      </div>
      <div className="pointer-events-none relative flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <BranchLine account={account} owner={owner} />
        <ReconciliationBadge label={account.reconciliation_label} />
      </div>
    </div>
  );
}
