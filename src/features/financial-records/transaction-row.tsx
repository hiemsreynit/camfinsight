"use client";

import { ArrowDownLeftIcon, ArrowLeftRightIcon, ArrowUpRightIcon } from "lucide-react";
import { shortBankDescription } from "@/lib/bank-description";
import { StatusBadge } from "@/components/shared/status-badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/lib/types/transactions";
import { fill, labels, statusLabels, transactionPanel, transactionsPage } from "./content";
import { SignedMoney } from "./line-table";
import { signedAmount } from "./queries";
import { toneOf } from "./rules";

export type TransactionRowProps = { transaction: Transaction; category: string; account: string; branch: string; showBranch: boolean; onOpen: (id: string) => void };

/** The list name: a bank record shortened to who and where (see shortBankDescription); the full text is on hover */
export const transactionName = (t: Pick<Transaction, "description" | "reference_number">) => (t.description ? shortBankDescription(t.description).text : null) || t.reference_number || labels.dash;

function Amount({ transaction, align }: { transaction: Transaction; align: "left" | "right" }) {
  return (
    <span className={align === "right" ? "flex flex-col items-end text-right" : "flex flex-col items-start text-left"}>
      <SignedMoney amount={signedAmount(transaction)} currency={transaction.original_currency} />
      {transaction.original_currency === "KHR" ? <span className="text-xs text-muted-foreground">{fill(transactionsPage.approx, { amount: formatMoney(Math.abs(transaction.usd_equivalent), "USD") })}</span> : null}
    </span>
  );
}

const Reconciliation = ({ transaction }: { transaction: Transaction }) =>
  transaction.reconciliation_status ? <StatusBadge tone={toneOf(transaction.reconciliation_status)}>{statusLabels[transaction.reconciliation_status]}</StatusBadge> : <span className="text-muted-foreground">{labels.dash}</span>;

/** Money in, money out or a transfer between own accounts: the small tinted arrow before the name */
function Direction({ transaction }: { transaction: Transaction }) {
  const kind = transaction.transaction_type === "TRANSFER" ? "transfer" : signedAmount(transaction) >= 0 ? "in" : "out";
  const Icon = kind === "transfer" ? ArrowLeftRightIcon : kind === "in" ? ArrowDownLeftIcon : ArrowUpRightIcon;
  return (
    <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4", kind === "in" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
      <Icon />
    </span>
  );
}

/** The amount in its currency, bold, with the currency code beside it; for KHR, ≈ USD beneath */
function TableAmount({ transaction }: { transaction: Transaction }) {
  return (
    <span className="flex flex-col items-end text-right">
      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <SignedMoney amount={signedAmount(transaction)} currency={transaction.original_currency} className="font-semibold" />
        <span className={cn("text-xs font-medium", transaction.original_currency === "KHR" ? "text-chart-3" : "text-muted-foreground")}>{transaction.original_currency}</span>
      </span>
      {transaction.original_currency === "KHR" ? (
        <span className="font-numeric text-xs tabular-nums whitespace-nowrap text-muted-foreground">{`${fill(transactionsPage.approx, { amount: formatMoney(Math.abs(transaction.usd_equivalent), "USD") })} USD`}</span>
      ) : null}
    </span>
  );
}

export function TransactionTableRow({ transaction, category, account, branch, showBranch, onOpen }: TransactionRowProps) {
  const categorised = category !== labels.dash;
  return (
    <TableRow data-row={transaction.transaction_id}>
      <TableCell className="whitespace-nowrap text-muted-foreground">{formatDay(transaction.transaction_date)}</TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex items-center gap-3">
          <Direction transaction={transaction} />
          <span className="flex min-w-0 flex-col wrap-anywhere">
            <button type="button" aria-label={fill(transactionsPage.open, { name: transactionName(transaction) })} title={transaction.description ?? undefined} className="w-fit text-left font-medium underline-offset-4 hover:text-primary hover:underline" onClick={() => onOpen(transaction.transaction_id)}>
              {transactionName(transaction)}
            </button>
            <span className="text-xs text-muted-foreground">{transactionPanel.sources[transaction.source]}</span>
          </span>
        </span>
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex flex-col wrap-anywhere">
          <span>{account}</span>
          {showBranch ? <span className="text-xs text-muted-foreground">{branch}</span> : null}
        </span>
      </TableCell>
      <TableCell>
        {categorised ? <StatusBadge tone={signedAmount(transaction) >= 0 ? "success" : "info"}>{category}</StatusBadge> : <span className="text-muted-foreground">{labels.dash}</span>}
      </TableCell>
      <TableCell>
        <Reconciliation transaction={transaction} />
      </TableCell>
      <TableCell className="text-right">
        <TableAmount transaction={transaction} />
      </TableCell>
    </TableRow>
  );
}

export function TransactionCard({ transaction, category, account, branch, showBranch, onOpen }: TransactionRowProps) {
  return (
    <li data-row={transaction.transaction_id} className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <button type="button" aria-label={fill(transactionsPage.open, { name: transactionName(transaction) })} title={transaction.description ?? undefined} className="-my-2.5 w-fit py-2.5 text-left font-medium text-primary underline-offset-4 hover:underline wrap-anywhere" onClick={() => onOpen(transaction.transaction_id)}>
            {transactionName(transaction)}
          </button>
          <span className="text-xs text-muted-foreground wrap-anywhere">{category}</span>
        </div>
        <span className="shrink-0">
          <Reconciliation transaction={transaction} />
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{transactionsPage.columnDate}</dt>
          <dd>{formatDay(transaction.transaction_date)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{transactionsPage.columnAmount}</dt>
          <dd>
            <Amount transaction={transaction} align="left" />
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-muted-foreground">{transactionsPage.columnAccount}</dt>
          <dd className="wrap-anywhere">{account}</dd>
        </div>
        <div className={showBranch ? undefined : "col-span-2"}>
          <dt className="text-xs text-muted-foreground">{transactionsPage.columnSource}</dt>
          <dd>{transactionPanel.sources[transaction.source]}</dd>
        </div>
        {showBranch ? (
          <div>
            <dt className="text-xs text-muted-foreground">{transactionsPage.columnBranch}</dt>
            <dd className="wrap-anywhere">{branch}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
