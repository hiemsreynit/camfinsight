"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { ChangeLine } from "@/components/shared/change-indicator";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatDateTime, formatSigned } from "@/lib/format";
import { cn } from "@/lib/utils";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { Balance, BalanceLines } from "./banking-ui";
import { common, details, fill, providers } from "./content";
import { getAccountReconciliations, getBalanceSeries, getFinancialAccount, getTransactions, ok, type AccountDetail } from "./banking-service";
import type { AccountDto } from "./banking-env";
import { monthLabel } from "./rules";
import { TransactionsTable } from "./transactions-table";
import { useBankingRead } from "./use-banking-api";

const BalanceChart = dynamic(() => import("./balance-chart"), { ssr: false, loading: () => <Skeleton className="h-64" /> });

export const date = (value: string) => formatDate(`${value}T12:00:00+07:00`);
const percent = (change: number | null) => (change === null ? null : `${formatSigned(change, 1)}%`);

export function Change({ change, text, rise = "good" }: { change: number | null; text: string; rise?: "good" | "bad" }) {
  if (change === null) return null;
  const good = (change >= 0) === (rise === "good");
  return <ChangeLine change={change} text={fill(text, { change: percent(change) ?? "" })} tone={good ? "good" : "bad"} />;
}

const STATUS_TONE: Record<string, StatusTone> = { DRAFT: "neutral", SUBMITTED: "info", RETURNED: "danger", SIGNED_OFF: "success" };

export function OverviewTab({ account }: { account: AccountDto }) {
  const id = account.financial_account_id;
  const currency = account.currency ?? "USD";
  const [range, setRange] = useState<"31d" | "90d" | "12m">("31d");
  const read = useBankingRead((env) => {
    const detail = getFinancialAccount(env, id);
    if (!detail.body.data) return detail as never;
    return ok({
      detail: detail.body.data,
      series: getBalanceSeries(env, id, { range }).body.data ?? [],
      recons: getAccountReconciliations(env, id, { limit: 3 }).body.data ?? [],
      latest: getTransactions(env, id, { date_from: null, date_to: null, size: "5" }).body.data,
      rate: env.rate,
    });
  });
  return (
    <BankingLoad read={read} skeleton={<BankingSkeleton />}>
      {(data) => {
        const d: AccountDetail = data.detail;
        const cashChange = d.balance_changes[0]?.change ?? null;
        const monthName = d.month ? monthLabel(d.month.period_month) : null;
        return (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card title={details.currentBalance} figure="balance">
                <BalanceLines account={d.account} rate={data.rate} />
                <Change change={cashChange} text={details.changeVsMonthEnd} />
              </Card>
              <Card title={monthName ? fill(details.moneyIn, { month: monthName }) : fill(details.moneyIn, { month: "—" })} figure="money-in">
                {d.month ? <Balance amount={d.month.money_in} currency={currency} className="text-2xl" /> : <span className="text-sm text-muted-foreground">{details.noStatementYet}</span>}
                {d.month ? <Change change={d.month.money_in_change} text={details.changeVsLastMonth} /> : null}
              </Card>
              <Card title={monthName ? fill(details.moneyOut, { month: monthName }) : fill(details.moneyOut, { month: "—" })} figure="money-out">
                {d.month ? <Balance amount={d.month.money_out} currency={currency} className="text-2xl" /> : <span className="text-sm text-muted-foreground">{details.noStatementYet}</span>}
                {d.month ? <Change change={d.month.money_out_change} text={details.changeVsLastMonth} rise="bad" /> : null}
              </Card>
              <Card title={details.unreconciled} figure="unreconciled">
                {d.unreconciled_lines === null ? (
                  <span className="text-sm text-muted-foreground">{details.noStatementYet}</span>
                ) : (
                  <>
                    <span className="font-numeric text-2xl font-semibold tabular-nums">{d.unreconciled_lines}</span>
                    <span className="text-sm text-muted-foreground">{fill(details.unreconciledOf, { count: d.month_line_count ?? 0, month: monthName ?? "" })}</span>
                  </>
                )}
              </Card>
            </div>
            <section aria-labelledby="balance-title" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5" data-slot="balance-chart">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="balance-title" className="text-lg font-semibold">
                  {details.balanceChart}
                </h2>
                <div role="group" aria-label={details.balanceChart} className="flex items-center rounded-lg bg-muted p-0.5">
                  {(
                    [
                      ["31d", details.range31d],
                      ["90d", details.range90d],
                      ["12m", details.range12m],
                    ] as const
                  ).map(([value, label]) => (
                    <Button key={value} type="button" variant="ghost" aria-pressed={range === value} onClick={() => setRange(value)} className={cn("h-10 px-3", range === value && "bg-card shadow-xs")}>
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
              <BalanceChart points={data.series} currency={currency} />
            </section>
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <section aria-labelledby="account-details-title" className="flex flex-col gap-3 rounded-xl border bg-card p-5" data-slot="account-details">
                <h2 id="account-details-title" className="text-lg font-semibold">
                  {details.accountDetails}
                </h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                  {account.provider ? <Row label={account.provider === "WING" ? details.rowProvider : details.rowBank} value={providers[account.provider]} /> : null}
                  {account.account_number_last4 ? <Row label={details.rowAccountNumber} value={fill(common.lastFour, { last4: account.account_number_last4 })} /> : null}
                  <Row label={details.rowCurrency} value={currency} />
                  <Row label={details.rowUsedBy} value={account.branch_name ?? common.businessWide} />
                  <Row label={details.rowLastStatement} value={d.last_statement ? monthLabel(d.last_statement.period_month) : "—"} />
                  <Row label={details.rowImported} value={d.last_statement ? formatDateTime(d.last_statement.imported_at) : "—"} />
                </dl>
              </section>
              <section aria-labelledby="recon-title" className="flex flex-col gap-3 rounded-xl border bg-card p-5" data-slot="reconciliation-card">
                <h2 id="recon-title" className="text-lg font-semibold">
                  {details.reconciliation}
                </h2>
                {data.recons.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{details.reconNone}</p>
                ) : (
                  <ul className="flex flex-col divide-y">
                    {data.recons.map((rec) => (
                      <li key={rec.reconciliation_id} data-row={rec.reconciliation_id} className="flex flex-col gap-2 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone={STATUS_TONE[rec.status]}>{details[`status${rec.status}` as keyof typeof details] as string}</StatusBadge>
                          <span className="text-sm font-medium">{monthLabel(rec.period_month)}</span>
                          <span className="text-xs text-muted-foreground">{formatDate(rec.updated_at)}</span>
                          {rec.statement_import_id ? (
                            <Link href={`/banking/import/${rec.statement_import_id}?step=reconcile`} aria-label={fill(details.reconOpenMonth, { month: monthLabel(rec.period_month) })} className="ml-auto inline-flex h-10 items-center px-2 text-sm font-medium text-primary hover:underline">
                              {details.reconOpen}
                            </Link>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={rec.total} aria-valuenow={rec.matched} aria-label={fill(details.reconMatched, { matched: rec.matched, total: rec.total })}>
                            <div className="h-full rounded-full bg-primary" style={{ width: `${rec.total === 0 ? 0 : (rec.matched / rec.total) * 100}%` }} />
                          </div>
                          <span className="font-numeric text-xs whitespace-nowrap tabular-nums text-muted-foreground">{fill(details.reconMatched, { matched: rec.matched, total: rec.total })}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
            <LatestTransactions id={id} till={false} latest={data.latest} />
          </div>
        );
      }}
    </BankingLoad>
  );
}

export function Card({ title, figure, children }: { title: string; figure: string; children: React.ReactNode }) {
  return (
    <div data-figure={figure} className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{value}</dd>
    </>
  );
}

export function LatestTransactions({ id, till, latest }: { id: string; till: boolean; latest: Awaited<ReturnType<typeof getTransactions>>["body"]["data"] }) {
  return (
    <section aria-labelledby="latest-title" className="flex flex-col rounded-xl border bg-card" data-slot="latest-transactions">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5">
        <h2 id="latest-title" className="text-lg font-semibold">
          {till ? details.latestTill : details.latest}
        </h2>
        {latest ? (
          <Link href={`/banking/accounts/${id}?tab=transactions`} className="inline-flex h-10 items-center px-2 text-sm font-medium text-primary hover:underline">
            {fill(details.viewAll, { count: latest.total })}
          </Link>
        ) : null}
      </div>
      {latest && latest.rows.length > 0 ? (
        <div className="border-t">
          <TransactionsTable rows={latest.rows} till={till} />
        </div>
      ) : (
        <p className="border-t p-5 text-sm text-muted-foreground">{details.noTransactions}</p>
      )}
    </section>
  );
}

