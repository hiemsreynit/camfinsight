"use client";

import { BanknoteIcon, LandmarkIcon, SmartphoneIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { Money } from "@/components/shared/money";
import type { AccountType } from "@/lib/types/financial-accounts";
import { details } from "./content";
import { accountEntries } from "./branch-figures-data";

const icons: Record<AccountType, typeof BanknoteIcon> = { CASH_TILL: BanknoteIcon, BANK_ACCOUNT: LandmarkIcon, MOBILE_WALLET: SmartphoneIcon };

export function BranchAccounts({ branch_id }: { branch_id: string }) {
  const { rows } = useFinanceRows();
  const entries = accountEntries(rows, branch_id);
  return (
    <section data-slot="branch-accounts" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{details.accounts}</h2>
      {entries.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {entries.map((entry) => {
            const Icon = icons[entry.account_type];
            return (
              <li key={entry.account_name} data-account={entry.account_name} className="flex items-start justify-between gap-3 wrap-anywhere">
                <div className="flex min-w-0 items-start gap-3">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-4" />
                  </span>
                  <div className="flex min-w-0 flex-col">
                    <span className="text-sm font-medium">{entry.account_name}</span>
                    {entry.mask ? <span className="text-xs text-muted-foreground">{entry.mask}</span> : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end text-sm">
                  {entry.balances.map((balance) => (
                    <Money key={balance.currency} amount={balance.amount} currency={balance.currency} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="text-xs text-muted-foreground">{details.accountsNote}</p>
    </section>
  );
}
