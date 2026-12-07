"use client";

import Link from "next/link";
import { StatusBadge } from "@/components/shared/status-badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { Money } from "@/components/shared/money";
import { formatMoney } from "@/lib/money";
import { formatDay } from "@/lib/format";
import type { Receipt } from "@/lib/types/receipts";
import { billsPage, fill, labels, receiptsPage, statusLabels } from "./content";
import { receiptAmount, toneOf } from "./rules";

// A receipt in the list, as a table row from `md:` and as a card below it; both carry `data-row="<receipt_id>"`. Every
// receipt opens on its own page, whatever its status. Nothing here is filtered by role: the branch column is the one
// thing the Owner sees and the Manager does not, and the list itself comes scoped from the server.
export const receiptHref = (receipt: Pick<Receipt, "receipt_id">) => `/financial-records/receipts/${receipt.receipt_id}`;

export type ReceiptRowProps = { receipt: Receipt; showBranch: boolean };

const Status = ({ receipt }: { receipt: Receipt }) => <StatusBadge tone={toneOf(receipt.status)}>{statusLabels[receipt.status]}</StatusBadge>;

/** The total with its currency; "—" when it isn't typed yet. A total with no currency is shown as a plain number. */
export function ReceiptTotal({ receipt, align = "right", withUsd = false }: { receipt: Pick<Receipt, "original_amount" | "original_currency" | "usd_equivalent">; align?: "left" | "right"; withUsd?: boolean }) {
  const align_ = align === "right" ? "items-end text-right" : "items-start text-left";
  if (receipt.original_amount === null) return <span className={`flex flex-col ${align_}`}>{labels.dash}</span>;
  return (
    <span className={`flex flex-col wrap-anywhere ${align_}`}>
      {receipt.original_currency ? <Money amount={receipt.original_amount} currency={receipt.original_currency} /> : <span className="font-numeric tabular-nums">{receiptAmount(receipt.original_amount, null)}</span>}
      {/* Its US dollar value under it, as on bills: one money column instead of a second one that is mostly "—" */}
      {withUsd && receipt.original_currency !== "USD" && receipt.usd_equivalent !== null ? (
        <span className="text-xs text-muted-foreground">{fill(billsPage.approx, { amount: formatMoney(receipt.usd_equivalent, "USD") })}</span>
      ) : null}
    </span>
  );
}

export function ReceiptTableRow({ receipt, showBranch }: ReceiptRowProps) {
  return (
    <TableRow data-row={receipt.receipt_id}>
      <TableCell className="font-medium">
        <Link href={receiptHref(receipt)} className="text-primary underline-offset-4 hover:underline">
          {receipt.receipt_code}
        </Link>
      </TableCell>
      <TableCell className="whitespace-normal wrap-anywhere">{receipt.vendor_name ?? labels.dash}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{receipt.receipt_date ? formatDay(receipt.receipt_date) : labels.dash}</TableCell>
      <TableCell className="whitespace-normal wrap-anywhere">{receipt.category_name ?? labels.dash}</TableCell>
      <TableCell className="whitespace-normal wrap-anywhere">{receipt.account_name ?? labels.dash}</TableCell>
      <TableCell className="text-right">
        <ReceiptTotal receipt={receipt} withUsd />
      </TableCell>
      <TableCell>
        <Status receipt={receipt} />
      </TableCell>
      {showBranch ? <TableCell className="whitespace-normal wrap-anywhere">{receipt.branch_name ?? labels.dash}</TableCell> : null}
    </TableRow>
  );
}

export function ReceiptCard({ receipt, showBranch }: ReceiptRowProps) {
  return (
    <li data-row={receipt.receipt_id} className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={receiptHref(receipt)} className="font-medium text-primary underline-offset-4 hover:underline">
            {receipt.receipt_code}
          </Link>
          <span className="text-sm wrap-anywhere">{receipt.vendor_name ?? labels.dash}</span>
          <span className="text-xs text-muted-foreground wrap-anywhere">{receipt.category_name ?? labels.dash}</span>
        </div>
        <Status receipt={receipt} />
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{receiptsPage.columnDate}</dt>
          <dd>{receipt.receipt_date ? formatDay(receipt.receipt_date) : labels.dash}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{receiptsPage.columnAmount}</dt>
          <dd>
            <ReceiptTotal receipt={receipt} align="left" withUsd />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{receiptsPage.columnPaidFrom}</dt>
          <dd className="wrap-anywhere">{receipt.account_name ?? labels.dash}</dd>
        </div>
        {showBranch ? (
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">{receiptsPage.columnBranch}</dt>
            <dd className="wrap-anywhere">{receipt.branch_name ?? labels.dash}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
