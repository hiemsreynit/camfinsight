"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MoreHorizontalIcon, PencilIcon, SlidersHorizontalIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useSalesRows } from "@/features/sales-management/sales-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { Money } from "@/components/shared/money";
import { ScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { orderBranches } from "@/lib/branch-helpers";
import { formatDate, formatQuantity } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { AdjustStockDialog, clearAdjustMark, isAdjustMarked, type AdjustState } from "./adjust-stock-dialog";
import { BranchFilter } from "@/components/shared/branch-filter";
import { DeactivateItemDialog } from "./deactivate-item-dialog";
import { answers, badges, branchFilterLabels, emptyStates, fill, itemDetails, labels, notFound } from "./content";
import { useItemLoad, useItemMovements, useItemRows } from "./item-rows-provider";
import { DetailSkeleton } from "./list-skeleton";
import { MovementsTable } from "./movements-table";
import { movementView, queryMovements } from "./queries";
import { formatPercent, isLow, isNegative, marginOf, stockRowsIn } from "./rules";
import { useItemActions } from "./use-item-actions";
import { useViewer } from "./use-viewer";

export function ItemDetails({ item_id }: { item_id: string }) {
  const root = useFocusOnArrival();
  const view = useView();
  const current = movementView(view.params);
  const viewer = useViewer(current.branch);
  const { rows } = useItemRows();
  const { rows: people } = useBusinessRows();
  const { rows: sales } = useSalesRows();
  const invoiceNumbers = Object.fromEntries(sales.invoices.map((invoice) => [invoice.invoice_id, invoice.invoice_number]));
  const rowsLoad = useItemLoad(false);
  const movementsLoad = useItemMovements(item_id);
  const load = { state: rowsLoad.state !== "ready" ? rowsLoad.state : movementsLoad, retry: rowsLoad.retry };
  const actions = useItemActions();
  const [adjusting, setAdjusting] = useTransientDialog<AdjustState>(null);
  // "Adjust stock" on the edit page marks the item before coming here: the dialog opens once the item is read
  const known = rows.items.some((row) => row.item_id === item_id);
  useEffect(() => {
    if (!known || !viewer.ready || !isAdjustMarked(item_id)) return;
    setAdjusting({ item_id, opener: null });
    // Forgotten once this effect has settled: an effect that runs twice (React's development check) still opens it
    const forget = setTimeout(clearAdjustMark, 0);
    return () => clearTimeout(forget);
  }, [known, viewer.ready, item_id, setAdjusting]);

  const item = rows.items.find((row) => row.item_id === item_id);
  // An item only exists once the items are read: until then, the skeleton, not "not found"
  if (!item && load.state !== "ready") {
    return <ScreenLoad state={load.state} skeleton={<DetailSkeleton />} errorText={answers.loadFailed} retryLabel={answers.tryAgain} onRetry={load.retry}>{null}</ScreenLoad>;
  }
  if (!item) return <NotFoundScreen title={notFound.title} href="/items" linkLabel={notFound.backToItems} />;

  const category = rows.item_categories.find((row) => row.item_category_id === item.item_category_id);
  const unit = rows.units.find((row) => row.unit_id === item.unit_id);
  const scopeBranch = viewer.scope.branch_id;
  const inScope = stockRowsIn(rows.item_stocks, item.item_id, viewer.scope.locked ? scopeBranch : null);
  const low = isLow(item, inScope);
  const negative = isNegative(inScope);
  const max = Math.max(...inScope.map((stock) => Math.abs(stock.quantity)), item.minimum_stock ?? 0, 1);
  const branchesInScope = orderBranches(viewer.branches.filter((branch) => inScope.some((stock) => stock.branch_id === branch.branch_id)));
  const margin = marginOf(item.selling_price, item.cost_price);
  const movements = queryMovements(rows, item.item_id, scopeBranch, current);
  const sub = [item.sku, category?.item_category_name].filter(Boolean).join(" · ");

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/items" className="inline-flex h-10 items-center" />}>{labels.backToItems}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="max-w-64 truncate" title={item.item_name}>
                {item.item_name}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-3">
              <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
                {item.item_name}
              </h1>
              <StatusBadge tone={item.is_active ? "success" : "neutral"}>{item.is_active ? badges.active : badges.inactive}</StatusBadge>
              {viewer.ready && low ? <StatusBadge tone="warning">{badges.lowStock}</StatusBadge> : null}
              {viewer.ready && negative ? <StatusBadge tone="danger">{badges.negativeStock}</StatusBadge> : null}
            </div>
            {sub ? <p className="mt-1 text-sm text-muted-foreground">{sub}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {viewer.ready ? (
              <Button type="button" variant="outline" className="h-10 px-4" onClick={(event) => setAdjusting({ item_id: item.item_id, opener: event.currentTarget })}>
                <SlidersHorizontalIcon aria-hidden="true" />
                {itemDetails.adjustStock}
              </Button>
            ) : null}
            {viewer.canWriteCatalog ? (
              <>
                <Link href={`/items/${item.item_id}/edit`} className={cn(buttonVariants(), "h-10 px-4")}>
                  <PencilIcon aria-hidden="true" />
                  {itemDetails.editItem}
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-10" aria-label={itemDetails.moreActions} />}>
                    <MoreHorizontalIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-48">
                    <DropdownMenuItem
                      className="h-10"
                      onClick={() => actions.request(item.is_active ? "deactivate" : "activate", item, moreTrigger())}
                    >
                      {item.is_active ? itemDetails.deactivate : itemDetails.activate}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <ScreenLoad
        state={viewer.ready ? load.state : "loading"}
        skeleton={<DetailSkeleton />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          
          load.retry();
        }}
      >
        <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <section data-slot="stock-card" className="flex flex-col gap-4 rounded-xl border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold">{itemDetails.stockCard}</h2>
              {item.minimum_stock != null ? (
                <p className="mt-0.5 text-sm text-muted-foreground">{fill(itemDetails.minimumStock, { n: formatQuantity(item.minimum_stock) })}</p>
              ) : null}
            </div>
            {inScope.length === 0 ? (
              <EmptyState title={emptyStates.noStock} className="py-6" />
            ) : (
              <ul className="flex flex-col gap-3">
                {branchesInScope.map((branch) => {
                  const stock = inScope.find((row) => row.branch_id === branch.branch_id)!;
                  const rowLow = item.minimum_stock != null && stock.quantity <= item.minimum_stock;
                  const rowNegative = stock.quantity < 0;
                  return (
                    <li key={branch.branch_id} data-stock-row={branch.branch_id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[9rem_1fr_auto]">
                      <span className="min-w-0 truncate text-sm" title={branch.branch_name}>
                        {branch.branch_name}
                      </span>
                      <span className="flex items-center justify-end gap-2 text-sm sm:order-3">
                        <span className="font-numeric tabular-nums">
                          {formatQuantity(stock.quantity)} <span className="font-sans text-xs text-muted-foreground">{unit?.unit_name}</span>
                        </span>
                        {rowLow ? <StatusBadge tone="warning">{badges.lowStock}</StatusBadge> : null}
                        {rowNegative ? <StatusBadge tone="danger">{badges.negativeStock}</StatusBadge> : null}
                      </span>
                      <span aria-hidden="true" className="col-span-2 h-2 overflow-hidden rounded-full bg-muted sm:order-2 sm:col-span-1">
                        <span
                          className={cn("block h-full rounded-full", rowLow || rowNegative ? "bg-chart-3" : "bg-primary")}
                          style={{ width: `${Math.max(0, Math.min(100, (Math.max(stock.quantity, 0) / max) * 100))}%` }}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {inScope.length > 0 ? <StockSummary rows={inScope} minimum={item.minimum_stock} cost={item.cost_price} unit={unit?.unit_name} /> : null}
          </section>

          <section data-slot="details-card" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <h2 className="text-base font-semibold">{itemDetails.detailsCard}</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm wrap-anywhere">
              <dt className="text-muted-foreground">{itemDetails.sku}</dt>
              <dd>{item.sku || NO_FIGURE}</dd>
              <dt className="text-muted-foreground">{itemDetails.category}</dt>
              <dd>{category?.item_category_name ?? NO_FIGURE}</dd>
              <dt className="text-muted-foreground">{itemDetails.unit}</dt>
              <dd>{unit?.unit_name ?? NO_FIGURE}</dd>
              <dt className="text-muted-foreground">{itemDetails.costPrice}</dt>
              <dd>
                <Money amount={item.cost_price} />
              </dd>
              <dt className="text-muted-foreground">{itemDetails.sellingPrice}</dt>
              <dd>
                <Money amount={item.selling_price} />
              </dd>
              <dt className="text-muted-foreground">{itemDetails.margin}</dt>
              <dd className="font-numeric tabular-nums">
                {margin.percent === null ? (
                  NO_FIGURE
                ) : (
                  <>
                    {formatPercent(margin.percent)} · <Money amount={margin.amount} />
                  </>
                )}
              </dd>
              <dt className="text-muted-foreground">{itemDetails.minimumStockRow}</dt>
              <dd>{item.minimum_stock != null ? `${formatQuantity(item.minimum_stock)} ${unit?.unit_name ?? ""}` : NO_FIGURE}</dd>
              <dt className="text-muted-foreground">{itemDetails.created}</dt>
              <dd>{formatDate(item.created_at)}</dd>
            </dl>
          </section>
        </div>

        <section data-slot="movements-card" className="rounded-xl border bg-card">
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold">{itemDetails.movements}</h2>
            {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} labels={branchFilterLabels} />}
          </div>
          <div className="border-t">
            <MovementsTable page={movements} rows={rows} people={people} branches={viewer.branches} invoiceNumbers={invoiceNumbers} onPageChange={view.setPage} />
          </div>
        </section>
      </ScreenLoad>
      <DeactivateItemDialog controller={actions} />
      <AdjustStockDialog state={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

/** The More actions button, which the menu item was opened from: focus returns to it */
const moreTrigger = () => Array.from(document.querySelectorAll<HTMLElement>(`[aria-label="${itemDetails.moreActions}"]`)).find((el) => el.offsetParent !== null) ?? null;

/** The foot of the stock card: how much there is in all, what it cost, and how many branches need restocking */
function StockSummary({ rows, minimum, cost, unit }: { rows: { quantity: number }[]; minimum: number | null | undefined; cost: number | null | undefined; unit: string | undefined }) {
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);
  const low = minimum == null ? null : rows.filter((row) => row.quantity <= minimum).length;
  return (
    <dl className="mt-auto grid grid-cols-3 gap-4 border-t pt-4">
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">{itemDetails.totalInStock}</dt>
        <dd className="font-numeric text-base tabular-nums">
          {formatQuantity(total)} <span className="font-sans text-xs font-normal text-muted-foreground">{unit}</span>
        </dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">{itemDetails.stockValue}</dt>
        <dd className="font-numeric text-base tabular-nums">{cost == null ? NO_FIGURE : <Money amount={Math.max(total, 0) * cost} />}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">{itemDetails.belowMinimum}</dt>
        <dd className={cn("font-numeric text-base tabular-nums", low ? "text-chart-3" : undefined)}>{low == null ? NO_FIGURE : low === 1 ? itemDetails.branchCount : fill(itemDetails.branchesCount, { n: low })}</dd>
      </div>
    </dl>
  );
}
