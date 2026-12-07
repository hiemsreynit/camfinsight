"use client";

import Link from "next/link";
import { PackageIcon, SearchXIcon, SlidersHorizontalIcon } from "lucide-react";
import { BranchFilter } from "@/components/shared/branch-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { SearchBox } from "@/components/shared/search-box";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderBranches } from "@/lib/branch-helpers";
import { formatQuantity } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { paginate } from "@/lib/page-size";
import type { useView } from "@/lib/use-view";
import type { Item } from "@/lib/types/inventory";
import { branchFilterLabels, fill, labels, stockTab } from "./content";
import type { ItemRows } from "./item-rows";
import { byText } from "./queries";
import { isLow, isNegative, round3, stockQuantity, stockRowsIn } from "./rules";
import type { Viewer } from "./use-viewer";

export type StockLevel = "all" | "low" | "out" | "negative";
const LEVELS: readonly StockLevel[] = ["all", "low", "out", "negative"];
const levelOf = (value: string | null): StockLevel => LEVELS.find((level) => level === value) ?? "all";

type Status = "negative" | "out" | "low" | "ok";
type StockRow = { item: Item; unit_name: string; total: number; byBranch: Record<string, number>; status: Status };

const STATUS_TONE: Record<Status, StatusTone> = { negative: "danger", out: "danger", low: "warning", ok: "success" };
const statusLabel = (status: Status) =>
  status === "negative" ? stockTab.levelNegative : status === "out" ? stockTab.outOfStock : status === "low" ? stockTab.levelLow : stockTab.inStock;

/** The worst state of the item's stock in scope: a negative branch first, then nothing left, then at or under the minimum */
function statusOf(item: Item, inScope: ItemRows["item_stocks"], total: number): Status {
  if (isNegative(inScope)) return "negative";
  if (total <= 0) return "out";
  if (isLow(item, inScope)) return "low";
  return "ok";
}

const matchesLevel = (status: Status, level: StockLevel) =>
  level === "all" || (level === "negative" ? status === "negative" : level === "out" ? status === "out" || status === "negative" : status !== "ok");

/**
 * One place to see and manage stock: every active item with its quantity per branch (or in the manager's branch), what
 * is low, out or negative, and an Adjust button per row that opens the adjust-stock dialog for that item and branch.
 * Built from the rows already loaded for the Items page, so it needs no request of its own.
 */
export function StockTab({
  rows,
  viewer,
  view,
  onAdjust,
}: {
  rows: ItemRows;
  viewer: Viewer;
  view: ReturnType<typeof useView>;
  onAdjust: (item_id: string | undefined, branch_id: string | undefined, opener: HTMLElement) => void;
}) {
  const q = view.params.get("q") ?? "";
  const level = levelOf(view.params.get("level"));
  const wanted = view.params.get("branch") || null;
  const scopeBranch = viewer.scope.branch_id;
  // An owner looking at every branch sees one column per active branch, with the total
  const columns = scopeBranch === null ? orderBranches(viewer.branches.filter((branch) => branch.is_active)) : [];

  // Only the branches shown count, so the total is the sum of the columns (an inactive branch's leftover stock is not in it)
  const shownIds = new Set(columns.map((branch) => branch.branch_id));
  const all: StockRow[] = rows.items
    .filter((item) => item.is_active)
    .sort((a, b) => byText(a.item_name, b.item_name))
    .map((item) => {
      const inScope = stockRowsIn(rows.item_stocks, item.item_id, scopeBranch).filter((stock) => scopeBranch !== null || shownIds.has(stock.branch_id));
      const total = round3(inScope.reduce((sum, stock) => sum + stock.quantity, 0));
      const byBranch = Object.fromEntries(columns.map((branch) => [branch.branch_id, stockQuantity(rows.item_stocks, item.item_id, branch.branch_id)]));
      return {
        item,
        unit_name: rows.units.find((unit) => unit.unit_id === item.unit_id)?.unit_name ?? "",
        total,
        byBranch,
        status: statusOf(item, inScope, total),
      };
    });

  const counts = {
    low: all.filter((row) => row.status === "low").length,
    out: all.filter((row) => row.status === "out").length,
    negative: all.filter((row) => row.status === "negative").length,
  };
  const needle = q.trim().toLowerCase();
  const kept = all.filter(
    (row) => matchesLevel(row.status, level) && (needle === "" || row.item.item_name.toLowerCase().includes(needle) || (row.item.sku ?? "").toLowerCase().includes(needle)),
  );
  const page = paginate(kept, view.params.get("page"), view.params.get("page_size"));

  const levelOptions: { value: StockLevel; label: string }[] = [
    { value: "all", label: stockTab.levelAll },
    { value: "low", label: stockTab.levelLow },
    { value: "out", label: stockTab.levelOut },
    { value: "negative", label: stockTab.levelNegative },
  ];
  const levelText = levelOptions.find((option) => option.value === level)?.label ?? stockTab.levelAll;
  const filtered = needle !== "" || level !== "all";
  // Adjusting needs a branch: the manager's own, or the one the owner filtered on (else the dialog asks)
  const adjustBranch = scopeBranch ?? wanted ?? undefined;

  if (all.length === 0) {
    return (
      <section className="rounded-xl border bg-card">
        <EmptyState icon={<PackageIcon />} title={stockTab.noItems} />
      </section>
    );
  }

  return (
    <section className="rounded-xl border bg-card" data-slot="stock-tab">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <p className="text-sm text-muted-foreground">{stockTab.subtitle}</p>
          <div className="flex flex-wrap gap-2" data-slot="stock-counts">
            {counts.low > 0 ? (
              <button type="button" className="rounded-full" onClick={() => view.set({ level: "low", page: null })}>
                <StatusBadge tone="warning">{fill(stockTab.lowCount, { n: counts.low })}</StatusBadge>
              </button>
            ) : null}
            {counts.out > 0 ? (
              <button type="button" className="rounded-full" onClick={() => view.set({ level: "out", page: null })}>
                <StatusBadge tone="danger">{fill(stockTab.outCount, { n: counts.out })}</StatusBadge>
              </button>
            ) : null}
            {counts.negative > 0 ? (
              <button type="button" className="rounded-full" onClick={() => view.set({ level: "negative", page: null })}>
                <StatusBadge tone="danger">{fill(stockTab.negativeCount, { n: counts.negative })}</StatusBadge>
              </button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchBox label={stockTab.search} q={q} onSearch={view.setSearch} />
          {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={wanted} onChange={(branch) => view.set({ branch, page: null })} labels={branchFilterLabels} />}
          <FilterMenu
            triggerLabel={fill(stockTab.level, { level: levelText })}
            value={level}
            options={levelOptions}
            onChange={(next) => view.set({ level: next === "all" ? null : next, page: null })}
          />
        </div>
      </div>

      {page.total === 0 ? (
        <EmptyState icon={<SearchXIcon />} title={stockTab.noMatchTitle}>
          {filtered ? (
            <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set({ q: null, level: null, page: null })}>
              {stockTab.clear}
            </Button>
          ) : null}
        </EmptyState>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <Table className="[&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">{stockTab.columnItem}</TableHead>
                  {columns.map((branch) => (
                    <TableHead key={branch.branch_id} scope="col" className="max-w-32 truncate text-right" title={branch.branch_name}>
                      {branch.branch_name}
                    </TableHead>
                  ))}
                  <TableHead scope="col" className="text-right">
                    {columns.length > 0 ? stockTab.columnTotal : stockTab.columnStock}
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    {stockTab.columnMinimum}
                  </TableHead>
                  <TableHead scope="col">{stockTab.columnStatus}</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">{stockTab.adjust}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {page.rows.map((row) => (
                  <TableRow key={row.item.item_id} data-row={row.item.item_id}>
                    <TableCell className="max-w-72">
                      <Link href={`/items/${row.item.item_id}`} className="block truncate font-medium hover:underline" title={row.item.item_name}>
                        {row.item.item_name}
                      </Link>
                      {row.item.sku ? <span className="block truncate text-xs text-muted-foreground">{row.item.sku}</span> : null}
                    </TableCell>
                    {columns.map((branch) => {
                      const quantity = row.byBranch[branch.branch_id];
                      const short = quantity < 0 || (row.item.minimum_stock != null && quantity <= row.item.minimum_stock);
                      return (
                        <TableCell key={branch.branch_id} className={`text-right font-numeric tabular-nums ${short ? "text-destructive" : ""}`}>
                          {formatQuantity(quantity)}
                        </TableCell>
                      );
                    })}
                    <TableCell className="text-right font-numeric tabular-nums font-medium">
                      {formatQuantity(row.total)} <span className="font-sans text-xs font-normal text-muted-foreground">{row.unit_name}</span>
                    </TableCell>
                    <TableCell className="text-right font-numeric tabular-nums text-muted-foreground">
                      {row.item.minimum_stock != null ? formatQuantity(row.item.minimum_stock) : NO_FIGURE}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={STATUS_TONE[row.status]}>{statusLabel(row.status)}</StatusBadge>
                    </TableCell>
                    <TableCell>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-10"
                        aria-label={fill(stockTab.adjustItem, { item_name: row.item.item_name })}
                        title={stockTab.adjust}
                        onClick={(event) => onAdjust(row.item.item_id, adjustBranch, event.currentTarget)}
                      >
                        <SlidersHorizontalIcon aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="divide-y border-t md:hidden">
            {page.rows.map((row) => (
              <li key={row.item.item_id} className="flex items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/items/${row.item.item_id}`} className="block truncate font-medium">
                    {row.item.item_name}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-numeric tabular-nums">
                      {formatQuantity(row.total)} <span className="font-sans text-xs text-muted-foreground">{row.unit_name}</span>
                    </span>
                    <StatusBadge tone={STATUS_TONE[row.status]}>{statusLabel(row.status)}</StatusBadge>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 shrink-0"
                  aria-label={fill(stockTab.adjustItem, { item_name: row.item.item_name })}
                  onClick={(event) => onAdjust(row.item.item_id, adjustBranch, event.currentTarget)}
                >
                  <SlidersHorizontalIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
          <ListFooter
            page={page}
            showing={stockTab.showing}
            labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
            onPageChange={view.setPage}
          />
        </>
      )}
    </section>
  );
}
