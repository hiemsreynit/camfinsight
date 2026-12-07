"use client";

import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AccountLogo, BalanceLines, BranchLine, ReconciliationBadge, Truncated } from "./banking-ui";
import { accountsPage, accountTypes, common, fill, overview } from "./content";
import type { AccountDto } from "./banking-service";
import { AccountMenu } from "./account-actions";
import { useRowLink } from "@/lib/use-row-link";

/**
 * Accounts as rows. Every account table uses the same fixed columns, so tables stacked on one page line up.
 * The type is said under the name ("Bank or wallet · ••1234"); `showBranch={false}` drops the Branch column
 * where every row has the same scope (the accounts shared by all branches).
 */
export function AccountRows({ accounts, owner, rate, menu = false, showBranch = true }: { accounts: AccountDto[]; owner: boolean; rate: number | null; menu?: boolean; showBranch?: boolean }) {
  const rowLink = useRowLink();
  const typeLine = (account: AccountDto) => {
    const detail = account.account_type === "CASH_TILL" ? overview.tillBalanceLine : account.account_number_last4 ? fill(common.lastFour, { last4: account.account_number_last4 }) : null;
    return detail ? `${accountTypes[account.account_type]} · ${detail}` : accountTypes[account.account_type];
  };
  return (
    <>
      {/* On a phone the table's seven-column width would scroll sideways and hide the balance: one card per account */}
      <ul data-slot="account-cards" className="divide-y md:hidden">
        {accounts.map((account) => {
          const href = `/banking/accounts/${account.financial_account_id}`;
          const link = rowLink(href);
          return (
            <li key={account.financial_account_id} data-row={account.financial_account_id} onClick={link.onClick} className={`${link.className} flex flex-col gap-3 p-4`}>
              <div className="flex items-start gap-3">
                <AccountLogo account={account} />
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={href} title={account.account_name} className="truncate font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                    {account.account_name}
                  </Link>
                  <Truncated text={typeLine(account)} className="text-xs text-muted-foreground" />
                </div>
                {menu && owner ? <AccountMenu account={account} className="-my-1 -mr-2 shrink-0" /> : null}
              </div>
              <div className="flex items-end justify-between gap-3">
                {showBranch ? <BranchLine account={account} owner={owner} /> : <span />}
                <BalanceLines account={account} rate={rate} align="end" size="sm" />
              </div>
              <ReconciliationBadge label={account.reconciliation_label} className="max-w-full self-start" />
            </li>
          );
        })}
      </ul>
      <div className="hidden md:block">
        <AccountTable accounts={accounts} owner={owner} rate={rate} menu={menu} showBranch={showBranch} />
      </div>
    </>
  );
}

function AccountTable({ accounts, owner, rate, menu, showBranch }: { accounts: AccountDto[]; owner: boolean; rate: number | null; menu: boolean; showBranch: boolean }) {
  const rowLink = useRowLink();
  return (
    <Table className="min-w-[44rem] table-fixed">
      <colgroup>
        <col />
        {showBranch ? <col className="w-56" /> : null}
        <col className="w-44" />
        <col className="w-52" />
        {menu && owner ? <col className="w-14" /> : null}
      </colgroup>
      <TableHeader>
        <TableRow>
          <TableHead className="px-4">{overview.colAccount}</TableHead>
          {showBranch ? <TableHead>{overview.colBranch}</TableHead> : null}
          <TableHead className="text-right">{overview.colBalance}</TableHead>
          <TableHead className="pl-6">{menu ? accountsPage.colStatus : overview.colReconciliation}</TableHead>
          {menu && owner ? <TableHead /> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {accounts.map((account) => {
          const detail = account.account_type === "CASH_TILL" ? overview.tillBalanceLine : account.account_number_last4 ? fill(common.lastFour, { last4: account.account_number_last4 }) : null;
          return (
            <TableRow key={account.financial_account_id} data-row={account.financial_account_id} {...rowLink(`/banking/accounts/${account.financial_account_id}`)}>
              <TableCell className="px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <AccountLogo account={account} />
                  <div className="flex min-w-0 flex-col">
                    <Link href={`/banking/accounts/${account.financial_account_id}`} title={account.account_name} className="truncate font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                      {account.account_name}
                    </Link>
                    <Truncated text={detail ? `${accountTypes[account.account_type]} · ${detail}` : accountTypes[account.account_type]} className="text-xs text-muted-foreground" />
                  </div>
                </div>
              </TableCell>
              {showBranch ? (
                <TableCell>
                  <BranchLine account={account} owner={owner} />
                </TableCell>
              ) : null}
              <TableCell className="text-right">
                <BalanceLines account={account} rate={rate} align="end" size="sm" />
              </TableCell>
              <TableCell className="pl-6">
                <ReconciliationBadge label={account.reconciliation_label} />
              </TableCell>
              {menu && owner ? (
                <TableCell>
                  <AccountMenu account={account} />
                </TableCell>
              ) : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
