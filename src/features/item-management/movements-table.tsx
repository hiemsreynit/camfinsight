"use client";

import Link from "next/link";
import { PackageIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFooter } from "@/components/shared/list-footer";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatQuantity, formatQuantityChange } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { findUser, type BusinessRows } from "@/lib/business-rows";
import type { Page } from "@/lib/page-size";
import type { MovementType, StockMovement } from "@/lib/types/inventory";
import type { Branch } from "@/lib/types/business-and-branches";
import { adjustmentsPage, emptyStates, itemDetails, labels, salesPage } from "./content";
import type { ItemRows } from "./item-rows";

const movementLabel: Record<MovementType, { text: string; tone: StatusTone }> = {
  INITIAL: { text: itemDetails.movementInitial, tone: "info" },
  SALE: { text: itemDetails.movementSale, tone: "success" },
  REFUND: { text: itemDetails.movementRefund, tone: "warning" },
  ADJUSTMENT: { text: itemDetails.movementAdjustment, tone: "neutral" },
  INVOICE_SENT: { text: itemDetails.movementInvoiceSent, tone: "info" },
  INVOICE_CANCELLED: { text: itemDetails.movementInvoiceCancelled, tone: "warning" },
  // The dictionary's other value isn't written by any screen; it reads as neutral
  TRANSFER: { text: itemDetails.movementAdjustment, tone: "neutral" },
};

const typeLabel = {
  INITIAL_STOCK: adjustmentsPage.typeInitial,
  STOCK_INCREASE: adjustmentsPage.typeIncrease,
  STOCK_DECREASE: adjustmentsPage.typeDecrease,
  STOCK_CORRECTION: adjustmentsPage.typeCorrection,
} as const;

const sourceLabel = {
  WALK_IN: salesPage.walkIn,
  POS: salesPage.pos,
  SHOPIFY: salesPage.shopify,
  WEBILL365: salesPage.webill365,
  FILE_IMPORT: salesPage.fileImport,
} as const;

type Described = { reference: React.ReactNode; detail: string | null; by: string };

function describe(movement: StockMovement, rows: ItemRows, people: BusinessRows, invoiceNumbers: Record<string, string>): Described {
  const name = (user_id?: string | null) => (user_id ? (findUser(people, user_id)?.user_name ?? NO_FIGURE) : NO_FIGURE);
  if (movement.movement_type === "SALE" || movement.movement_type === "REFUND") {
    const found = rows.sales.find((row) => row.sale.sale_id === movement.reference_id);
    // An item's page reads its movements, not every sale: the movement carries the sale's number and who recorded it
    if (!found) {
      if (!movement.reference_id || !movement.reference_label) return { reference: NO_FIGURE, detail: null, by: movement.by_name ?? NO_FIGURE };
      return {
        reference: (
          <Link href={`/items/sales/${movement.reference_id}`} className="-my-2.5 inline-flex min-h-10 items-center rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
            {movement.reference_label}
          </Link>
        ),
        detail: null,
        by: movement.by_name ?? NO_FIGURE,
      };
    }
    const { sale } = found;
    return {
      reference: (
        <Link href={`/items/sales/${sale.sale_id}`} className="-my-2.5 inline-flex min-h-10 items-center rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
          {sale.sale_reference ?? itemDetails.walkInSale}
        </Link>
      ),
      detail: sale.sale_reference ? sourceLabel[sale.source] : null,
      by: movement.movement_type === "SALE" ? name(sale.recorded_by_user_id) : name(sale.reversed_by_user_id),
    };
  }
  if (movement.movement_type === "INVOICE_SENT" || movement.movement_type === "INVOICE_CANCELLED") {
    const label = movement.reference_id ? invoiceNumbers[movement.reference_id] : undefined;
    if (!movement.reference_id || !label) return { reference: NO_FIGURE, detail: null, by: NO_FIGURE };
    return {
      reference: (
        <Link href={`/sales/invoices/${movement.reference_id}`} title={label} className="-my-2.5 inline-flex min-h-10 items-center rounded-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
          {label}
        </Link>
      ),
      detail: null,
      by: NO_FIGURE,
    };
  }
  const adjustment = rows.stock_adjustments.find((row) => row.stock_adjustment_id === movement.reference_id);
  return {
    reference: adjustment?.reason ?? NO_FIGURE,
    detail: adjustment ? typeLabel[adjustment.adjustment_type] : null,
    by: adjustment ? name(adjustment.user_id) : (movement.by_name ?? NO_FIGURE),
  };
}

export function MovementsTable({
  page,
  rows,
  people,
  branches,
  invoiceNumbers = {},
  onPageChange,
}: {
  page: Page<StockMovement>;
  rows: ItemRows;
  people: BusinessRows;
  branches: Branch[];
  invoiceNumbers?: Record<string, string>;
  onPageChange: (page: number) => void;
}) {
  const branchName = (id: string) => branches.find((branch) => branch.branch_id === id)?.branch_name ?? id;
  if (page.total === 0) return <EmptyState icon={<PackageIcon />} title={emptyStates.noMovements} />;
  const heads = [itemDetails.columnDate, itemDetails.columnMovement];
  return (
    <>
      <div className="hidden md:block">
        <Table className="min-w-[52rem] [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-5">
          <TableHeader>
            <TableRow>
              {heads.map((head) => (
                <TableHead key={head} scope="col">
                  {head}
                </TableHead>
              ))}
              <TableHead scope="col" className="text-right">
                {itemDetails.columnChange}
              </TableHead>
              <TableHead scope="col" className="text-right">
                {itemDetails.columnBalance}
              </TableHead>
              <TableHead scope="col">{itemDetails.columnBranch}</TableHead>
              <TableHead scope="col">{itemDetails.columnReference}</TableHead>
              <TableHead scope="col">{itemDetails.columnBy}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {page.rows.map((movement) => {
              const info = describe(movement, rows, people, invoiceNumbers);
              const kind = movementLabel[movement.movement_type];
              return (
                <TableRow key={movement.movement_id} data-row={movement.movement_id}>
                  <TableCell className="text-muted-foreground">{formatDateTime(movement.created_at)}</TableCell>
                  <TableCell>
                    <StatusBadge tone={kind.tone}>{kind.text}</StatusBadge>
                  </TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">{formatQuantityChange(movement.quantity_change)}</TableCell>
                  <TableCell className="text-right font-numeric tabular-nums">{formatQuantity(movement.quantity_after)}</TableCell>
                  <TableCell>{branchName(movement.branch_id)}</TableCell>
                  <TableCell className="max-w-64 whitespace-normal">
                    <div className="flex flex-col text-sm">
                      <span className="break-words">{info.reference}</span>
                      {info.detail ? <span className="text-xs text-muted-foreground">{info.detail}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell>{info.by}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y md:hidden">
        {page.rows.map((movement) => {
          const info = describe(movement, rows, people, invoiceNumbers);
          const kind = movementLabel[movement.movement_type];
          return (
            <li key={movement.movement_id} data-row={movement.movement_id} className="flex flex-col gap-2 p-4 wrap-anywhere">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge tone={kind.tone}>{kind.text}</StatusBadge>
                <span className="text-xs text-muted-foreground">{formatDateTime(movement.created_at)}</span>
              </div>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-numeric tabular-nums">
                  {formatQuantityChange(movement.quantity_change)} <span className="text-muted-foreground">→ {formatQuantity(movement.quantity_after)}</span>
                </span>
                <span>{branchName(movement.branch_id)}</span>
              </div>
              <div className="flex flex-col text-sm">
                <span>{info.reference}</span>
                {info.detail ? <span className="text-xs text-muted-foreground">{info.detail}</span> : null}
              </div>
              <span className="text-xs text-muted-foreground">{info.by}</span>
            </li>
          );
        })}
      </ul>
      <ListFooter
        page={page}
        showing={itemDetails.showing}
        labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
        onPageChange={onPageChange}
      />
    </>
  );
}
