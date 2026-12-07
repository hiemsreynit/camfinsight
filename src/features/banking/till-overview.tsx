"use client";

import { formatMoney } from "@/lib/money";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { Change, Card, LatestTransactions, Row, date } from "./overview-tab";
import { common, details } from "./content";
import { getFinancialAccount, getTransactions, ok } from "./banking-service";
import type { AccountDto } from "./banking-env";
import { useBankingRead } from "./use-banking-api";

export function TillOverview({ account }: { account: AccountDto }) {
  const id = account.financial_account_id;
  const read = useBankingRead((env) => {
    const detail = getFinancialAccount(env, id);
    if (!detail.body.data) return detail as never;
    return ok({ detail: detail.body.data, latest: getTransactions(env, id, { date_from: null, date_to: null, size: "5" }).body.data });
  });
  return (
    <BankingLoad read={read} skeleton={<BankingSkeleton cards={2} />}>
      {(data) => (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title={details.tillBalanceTitle} figure="till-balance">
              {account.balances.map((balance) => (
                <div key={balance.currency} data-currency={balance.currency} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="font-numeric text-2xl font-semibold tabular-nums">{formatMoney(balance.current_balance, balance.currency)}</span>
                    <span className="text-xs font-medium text-muted-foreground">{balance.currency}</span>
                  </span>
                  <Change change={data.detail.balance_changes.find((c) => c.currency === balance.currency)?.change ?? null} text={details.changeVsMonthEnd} />
                </div>
              ))}
            </Card>
            <section aria-labelledby="till-details-title" className="flex flex-col gap-3 rounded-xl border bg-card p-5" data-slot="account-details">
              <h2 id="till-details-title" className="text-lg font-semibold">
                {details.accountDetails}
              </h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <Row label={details.usedByTill} value={account.branch_name ?? common.businessWide} />
                <Row label={details.rowOpened} value={date(account.opening_balance_date)} />
                <Row label={details.rowStatus} value={account.is_active ? details.active : details.deactivated} />
              </dl>
            </section>
          </div>
          <LatestTransactions id={id} till latest={data.latest} />
        </div>
      )}
    </BankingLoad>
  );
}
