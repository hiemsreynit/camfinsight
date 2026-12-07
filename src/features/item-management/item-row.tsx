"use client";

import { useRef } from "react";
import Link from "next/link";
import { MoreHorizontalIcon, PackageIcon, StoreIcon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { notify } from "@/components/shared/toaster";
import { publishItemAction } from "@/features/shopify-integration/actions";
import { publishText } from "@/features/shopify-integration/content";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { formatQuantity } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { badges, fill, itemsPage, labels } from "./content";
import type { ItemListRow } from "./queries";
import { formatPercent, marginOf } from "./rules";
import { useRowLink } from "@/lib/use-row-link";
import { useViewer } from "./use-viewer";

export type ItemAction = "deactivate" | "activate";

type OnAction = (action: ItemAction, row: ItemListRow, trigger: HTMLElement | null) => void;

export function ItemMenu({ row, onAction }: { row: ItemListRow; onAction: OnAction }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const { item } = row;
  // Publishing to the store is the Business Owner's (the service refuses a manager too), so it isn't offered to a Branch Manager
  const viewer = useViewer(null);

  /** Adds the item to the connected Shopify store(s): name, SKU and price, no stock */
  const publish = async () => {
    if (!item.sku?.trim()) {
      notify({ title: publishText.noSku, tone: "error" });
      return;
    }
    const result = await publishItemAction({ item_name: item.item_name, sku: item.sku.trim(), price: item.selling_price });
    if (!result.ok) {
      notify({ title: result.message, tone: "error" });
      return;
    }
    notify({ title: result.data.some((store) => store.result === "CREATED") ? publishText.created : publishText.existing });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(labels.actionsFor, { name: item.item_name })} />}
      >
        <MoreHorizontalIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuItem className="h-10" render={<Link href={`/items/${item.item_id}`} />}>
          {itemsPage.viewDetails}
        </DropdownMenuItem>
        <DropdownMenuItem className="h-10" render={<Link href={`/items/${item.item_id}/edit`} />}>
          {itemsPage.editItem}
        </DropdownMenuItem>
        {item.is_active && viewer.canWriteCatalog ? (
          <DropdownMenuItem className="h-10" onClick={publish}>
            <StoreIcon aria-hidden="true" />
            {publishText.menu}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem className="h-10" onClick={() => onAction(item.is_active ? "deactivate" : "activate", row, trigger.current)}>
          {item.is_active ? itemsPage.deactivateItem : itemsPage.activateItem}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const Tile = () => (
  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
    <PackageIcon className="size-4" />
  </span>
);

function NameBlock({ row }: { row: ItemListRow }) {
  const { item } = row;
  const sub = [item.sku, row.category_name].filter(Boolean).join(" · ");
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Tile />
      <div className="flex min-w-0 flex-col">
        <Link
          href={`/items/${item.item_id}`}
          title={item.item_name}
          className="-my-2.5 block w-fit max-w-full truncate rounded-sm py-2.5 text-sm font-medium outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {item.item_name}
        </Link>
        <span className="truncate text-xs text-muted-foreground" title={sub}>
          {sub}
        </span>
      </div>
    </div>
  );
}

export function StockBadges({ low, negative }: { low: boolean; negative: boolean }) {
  if (!low && !negative) return <span className="text-sm text-muted-foreground">{NO_FIGURE}</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {low ? <StatusBadge tone="warning">{badges.lowStock}</StatusBadge> : null}
      {negative ? <StatusBadge tone="danger">{badges.negativeStock}</StatusBadge> : null}
    </span>
  );
}

const Active = ({ active }: { active: boolean }) => (
  <StatusBadge tone={active ? "success" : "neutral"}>{active ? badges.active : badges.inactive}</StatusBadge>
);

const Stock = ({ row }: { row: ItemListRow }) => (
  <span className="whitespace-nowrap font-numeric tabular-nums" data-stock={row.item.item_id}>
    {formatQuantity(row.stock)} <span className="font-sans text-xs text-muted-foreground">{row.unit_name}</span>
  </span>
);

const marginText = (row: ItemListRow) => {
  const { percent } = marginOf(row.item.selling_price, row.item.cost_price);
  return percent === null ? NO_FIGURE : formatPercent(percent);
};

export function ItemTableRow({ row, canWrite, onAction }: { row: ItemListRow; canWrite: boolean; onAction: OnAction }) {
  const { item } = row;
  const rowLink = useRowLink()(`/items/${item.item_id}`);
  return (
    <TableRow data-row={item.item_id} {...rowLink}>
      <TableCell className="max-w-72 min-w-56">
        <NameBlock row={row} />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={item.cost_price} />
      </TableCell>
      <TableCell className="text-right">
        <Money amount={item.selling_price} />
      </TableCell>
      <TableCell className="text-right font-numeric tabular-nums">{marginText(row)}</TableCell>
      <TableCell className="text-right">
        <Stock row={row} />
      </TableCell>
      <TableCell>
        <StockBadges low={row.low} negative={row.negative} />
      </TableCell>
      <TableCell>
        <Active active={item.is_active} />
      </TableCell>
      {canWrite ? (
        <TableCell className="w-12 text-right">
          <ItemMenu row={row} onAction={onAction} />
        </TableCell>
      ) : null}
    </TableRow>
  );
}

export function ItemCard({ row, canWrite, onAction }: { row: ItemListRow; canWrite: boolean; onAction: OnAction }) {
  const { item } = row;
  const figure = (label: string, value: React.ReactNode) => (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm">{value}</dd>
    </div>
  );
  return (
    <li data-row={item.item_id} className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <NameBlock row={row} />
        {canWrite ? <ItemMenu row={row} onAction={onAction} /> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Active active={item.is_active} />
        <StockBadges low={row.low} negative={row.negative} />
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 min-[420px]:grid-cols-4">
        {figure(itemsPage.columnCost, <Money amount={item.cost_price} />)}
        {figure(itemsPage.columnPrice, <Money amount={item.selling_price} />)}
        {figure(itemsPage.columnMargin, <span className="font-numeric tabular-nums">{marginText(row)}</span>)}
        {figure(itemsPage.columnStock, <Stock row={row} />)}
      </dl>
    </li>
  );
}
