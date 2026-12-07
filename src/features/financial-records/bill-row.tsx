"use client";

import Link from "next/link";
import { MoreHorizontalIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/format";
import { billUsd, displayedStatus } from "@/lib/finance-figures";
import type { Bill, BillListRow } from "@/lib/types/bills";
import { cn } from "@/lib/utils";
import { billActionLabels, billsPage, fill, labels, statusLabels } from "./content";
import { MoneyCell } from "./money-cell";
import { billActions, toneOf, type BillAction } from "./rules";
import { useRowLink } from "@/lib/use-row-link";

export const billName = (bill: Pick<Bill, "bill_number">) => bill.bill_number ?? billsPage.draftBill;

export const billHref = (bill_id: string) => `/financial-records/bills/${bill_id}`;

const hrefFor = (bill_id: string, action: BillAction) => {
  if (action === "edit") return `${billHref(bill_id)}/edit`;
  const query: Record<BillAction, string> = { export: "export", record_payment: "pay", view_payment: "view_payment", edit: "edit", cancel: "cancel", delete: "delete" };
  return `${billHref(bill_id)}?action=${query[action]}`;
};

export type BillRowProps = { bill: BillListRow; category: string; branch: string; showBranch: boolean; canCancel: boolean };

export function BillMenu({ bill, canCancel }: { bill: BillListRow; canCancel: boolean }) {
  const { header, menu } = billActions(displayedStatus(bill), canCancel);
  // The row menu lists the page's buttons and its menu in one, the payment first
  const items = [...header, ...menu].sort((a, b) => order(a.action) - order(b.action));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: billName(bill) })} />}>
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {items.map((item) =>
          item.disabled ? (
            <DropdownMenuItem key={item.action} disabled className="h-10 justify-between gap-3">
              {billActionLabels[item.action]}
              <span className="text-xs text-muted-foreground">{billActionLabels[item.disabled]}</span>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={item.action} className="h-10" render={<Link href={hrefFor(bill.bill_id, item.action)} />}>
              {billActionLabels[item.action]}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const ORDER: BillAction[] = ["record_payment", "view_payment", "export", "edit", "cancel", "delete"];
const order = (action: BillAction) => ORDER.indexOf(action);

function StatusCell({ bill }: { bill: BillListRow }) {
  const status = displayedStatus(bill);
  return <StatusBadge tone={toneOf(status)}>{statusLabels[status]}</StatusBadge>;
}

const balanceClass = (bill: BillListRow) => (displayedStatus(bill) === "OVERDUE" ? "text-destructive" : undefined);

export function BillTableRow({ bill, category, branch, showBranch, canCancel }: BillRowProps) {
  const rowLink = useRowLink()(billHref(bill.bill_id));
  return (
    <TableRow data-row={bill.bill_id} {...rowLink}>
      <TableCell className="font-medium">
        <Link href={billHref(bill.bill_id)} className="text-primary underline-offset-4 hover:underline">
          {billName(bill)}
        </Link>
      </TableCell>
      <TableCell className="whitespace-normal">
        <span className="flex flex-col wrap-anywhere">
          <span>{bill.supplier_name}</span>
          <span className="text-xs text-muted-foreground">{category}</span>
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{bill.bill_date ? formatDay(bill.bill_date) : labels.dash}</TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{bill.due_date ? formatDay(bill.due_date) : labels.dash}</TableCell>
      <TableCell className="text-right">
        <MoneyCell amount={bill.total_amount} currency={bill.currency} usd={bill.usd_equivalent} />
      </TableCell>
      <TableCell className="text-right">
        <MoneyCell amount={bill.balance_due} currency={bill.currency} usd={billUsd(bill, bill.balance_due)} className={balanceClass(bill)} />
      </TableCell>
      <TableCell>
        <StatusCell bill={bill} />
      </TableCell>
      {showBranch ? <TableCell className="whitespace-normal wrap-anywhere">{branch}</TableCell> : null}
      <TableCell className="w-12">
        <BillMenu bill={bill} canCancel={canCancel} />
      </TableCell>
    </TableRow>
  );
}

export function BillCard({ bill, category, branch, showBranch, canCancel }: BillRowProps) {
  return (
    <li data-row={bill.bill_id} className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={billHref(bill.bill_id)} className="font-medium text-primary underline-offset-4 hover:underline">
            {billName(bill)}
          </Link>
          <span className="text-sm wrap-anywhere">{bill.supplier_name}</span>
          <span className="text-xs text-muted-foreground wrap-anywhere">{category}</span>
        </div>
        <div className="flex items-center gap-1">
          <StatusCell bill={bill} />
          <BillMenu bill={bill} canCancel={canCancel} />
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">{billsPage.columnBillDate}</dt>
          <dd>{bill.bill_date ? formatDay(bill.bill_date) : labels.dash}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{billsPage.columnDue}</dt>
          <dd>{bill.due_date ? formatDay(bill.due_date) : labels.dash}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{billsPage.columnTotal}</dt>
          <dd>
            <MoneyCell amount={bill.total_amount} currency={bill.currency} usd={bill.usd_equivalent} align="left" />
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{billsPage.columnBalance}</dt>
          <dd>
            <MoneyCell amount={bill.balance_due} currency={bill.currency} usd={billUsd(bill, bill.balance_due)} className={cn(balanceClass(bill))} align="left" />
          </dd>
        </div>
        {showBranch ? (
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">{billsPage.columnBranch}</dt>
            <dd className="wrap-anywhere">{branch}</dd>
          </div>
        ) : null}
      </dl>
    </li>
  );
}
