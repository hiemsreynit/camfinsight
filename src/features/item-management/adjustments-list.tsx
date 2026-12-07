"use client";

import { InfoIcon, ScaleIcon, SearchXIcon, SlidersHorizontalIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatQuantity, formatQuantityChange } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { findUser } from "@/lib/business-rows";
import type { AdjustmentType } from "@/lib/types/inventory";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { AdjustStockDialog, type AdjustState } from "./adjust-stock-dialog";
import { BranchFilter } from "@/components/shared/branch-filter";
import { adjustmentsPage, answers, branchFilterLabels, emptyStates, fill, labels, noFilterMatch, noMatch } from "./content";
import { useItemLoad, useItemRows } from "./item-rows-provider";
import { ListSkeleton } from "./list-skeleton";
import { ADJUSTMENT_TYPES, adjustmentView, queryAdjustments, type AdjustmentListRow } from "./queries";
import { SearchBox } from "@/components/shared/search-box";
import { useViewer } from "./use-viewer";

const typeBadge: Record<AdjustmentType, { text: string; tone: StatusTone }> = {
  INITIAL_STOCK: { text: adjustmentsPage.typeInitial, tone: "info" },
  STOCK_INCREASE: { text: adjustmentsPage.typeIncrease, tone: "success" },
  STOCK_DECREASE: { text: adjustmentsPage.typeDecrease, tone: "warning" },
  STOCK_CORRECTION: { text: adjustmentsPage.typeCorrection, tone: "neutral" },
};

export function AdjustmentsList() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = adjustmentView(view.params);
  const viewer = useViewer(current.branch);
  const { rows } = useItemRows();
  const { rows: people } = useBusinessRows();
  const load = useItemLoad(false);
  const [adjusting, setAdjusting] = useTransientDialog<AdjustState>(null);

  const scopeBranch = viewer.scope.branch_id;
  const page = queryAdjustments(rows, current, scopeBranch);
  // No data yet is the business's (or the manager's branch's), not what the owner's Branch filter leaves
  const noData = rows.stock_adjustments.filter((a) => !viewer.scope.locked || a.branch_id === scopeBranch).length === 0;
  const searching = current.q.trim() !== "";
  const showBranch = scopeBranch === null;
  const branchName = (id: string) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? id;
  const userName = (id: string) => findUser(people, id)?.user_name ?? NO_FIGURE;

  const typeOptions = [{ value: "", label: adjustmentsPage.typeAll }, ...ADJUSTMENT_TYPES.map((type) => ({ value: type, label: typeBadge[type].text }))];
  const typeLabel = typeOptions.find((option) => option.value === (current.type ?? ""))?.label ?? adjustmentsPage.typeAll;

  // Without its stock movement, an adjustment only has the amount it moved: a decrease takes that many away
  const signedQuantity = (type: AdjustmentListRow["adjustment"]["adjustment_type"], quantity: number) => (type === "STOCK_DECREASE" ? -Math.abs(quantity) : quantity);
  const quantityOf = (row: AdjustmentListRow) =>
    row.adjustment.adjustment_type === "STOCK_CORRECTION" && row.movement
      ? fill(adjustmentsPage.setTo, { count: formatQuantity(row.movement.quantity_after), change: formatQuantityChange(row.movement.quantity_change) })
      : formatQuantityChange(row.movement?.quantity_change ?? signedQuantity(row.adjustment.adjustment_type, row.adjustment.quantity));

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {adjustmentsPage.title}
          </h1>
          {viewer.ready ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {viewer.scope.locked ? fill(adjustmentsPage.subtitleManager, { branch_name: viewer.ownBranch?.branch_name ?? "" }) : adjustmentsPage.subtitle}
            </p>
          ) : null}
        </div>
        <Button type="button" className="h-10 px-4" onClick={(event) => setAdjusting({ opener: event.currentTarget })}>
          <SlidersHorizontalIcon aria-hidden="true" />
          {adjustmentsPage.adjustStock}
        </Button>
      </div>

      <ScreenLoad
        state={viewer.ready ? load.state : "loading"}
        skeleton={<ListSkeleton />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          
          load.retry();
        }}
      >
        <section className="rounded-xl border bg-card">
          {noData ? (
            <EmptyState icon={<ScaleIcon />} title={emptyStates.noAdjustments} />
          ) : (
            <>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={adjustmentsPage.search} q={current.q} onSearch={view.setSearch} />
                {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} labels={branchFilterLabels} />}
                <FilterMenu
                  triggerLabel={fill(adjustmentsPage.type, { type: typeLabel })}
                  value={current.type ?? ""}
                  options={typeOptions}
                  onChange={(type) => view.set({ type: type === "" ? null : type })}
                />
              </div>
              {page.total === 0 ? (
                <EmptyState
                  icon={<SearchXIcon />}
                  title={searching ? fill(noMatch.adjustments.title, { search: current.q.trim() }) : noFilterMatch.adjustments.title}
                  text={searching ? noMatch.adjustments.text : undefined}
                >
                  <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set(searching ? { q: null } : { branch: null, type: null })}>
                    {searching ? noMatch.adjustments.clear : noFilterMatch.adjustments.clear}
                  </Button>
                </EmptyState>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table className="min-w-[64rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">{adjustmentsPage.columnDate}</TableHead>
                          <TableHead scope="col">{adjustmentsPage.columnItem}</TableHead>
                          <TableHead scope="col">{adjustmentsPage.columnType}</TableHead>
                          <TableHead scope="col" className="text-right">
                            {adjustmentsPage.columnQuantity}
                          </TableHead>
                          {showBranch ? <TableHead scope="col">{adjustmentsPage.columnBranch}</TableHead> : null}
                          <TableHead scope="col">{adjustmentsPage.columnReason}</TableHead>
                          <TableHead scope="col">{adjustmentsPage.columnBy}</TableHead>
                          <TableHead scope="col" className="text-right">
                            {adjustmentsPage.columnWrittenOff}
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {page.rows.map((row) => {
                          const { adjustment, item } = row;
                          const badge = typeBadge[adjustment.adjustment_type];
                          return (
                            <TableRow key={adjustment.stock_adjustment_id} data-row={adjustment.stock_adjustment_id}>
                              <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(adjustment.adjusted_at)}</TableCell>
                              <TableCell className="max-w-64">
                                <div className="flex min-w-0 flex-col">
                                  <span className="truncate text-sm font-medium" title={item?.item_name}>
                                    {item?.item_name}
                                  </span>
                                  <span className="truncate text-xs text-muted-foreground">{item?.sku ?? NO_FIGURE}</span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
                              </TableCell>
                              <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{quantityOf(row)}</TableCell>
                              {showBranch ? <TableCell>{branchName(adjustment.branch_id)}</TableCell> : null}
                              <TableCell className="max-w-64 whitespace-normal">{adjustment.reason ?? NO_FIGURE}</TableCell>
                              <TableCell>{userName(adjustment.user_id)}</TableCell>
                              <TableCell className="text-right">
                                <Money amount={row.written_off} />
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y md:hidden">
                    {page.rows.map((row) => {
                      const { adjustment, item } = row;
                      const badge = typeBadge[adjustment.adjustment_type];
                      return (
                        <li key={adjustment.stock_adjustment_id} data-row={adjustment.stock_adjustment_id} className="flex flex-col gap-2 p-4 wrap-anywhere">
                          <div className="flex items-center justify-between gap-2">
                            <StatusBadge tone={badge.tone}>{badge.text}</StatusBadge>
                            <span className="text-xs text-muted-foreground">{formatDateTime(adjustment.adjusted_at)}</span>
                          </div>
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-medium" title={item?.item_name}>
                                {item?.item_name}
                              </span>
                              <span className="truncate text-xs text-muted-foreground">{item?.sku ?? NO_FIGURE}</span>
                            </span>
                            <span className="shrink-0 font-numeric text-sm tabular-nums">{quantityOf(row)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {[showBranch ? branchName(adjustment.branch_id) : null, userName(adjustment.user_id)].filter(Boolean).join(" · ")}
                          </p>
                          {adjustment.reason ? <p className="text-sm">{adjustment.reason}</p> : null}
                          {row.written_off !== null ? (
                            <p className="text-xs text-muted-foreground">
                              {adjustmentsPage.columnWrittenOff} · <Money amount={row.written_off} />
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                  <ListFooter
                    page={page}
                    showing={adjustmentsPage.showing}
                    labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                    onPageChange={view.setPage}
                  />
                </>
              )}
            </>
          )}
        </section>

        <div className="flex gap-3 rounded-xl border border-primary/30 bg-card p-4">
          <InfoIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="flex flex-col gap-0.5">
            <p className="text-sm font-medium">{adjustmentsPage.noteTitle}</p>
            <p className="text-sm text-muted-foreground">{adjustmentsPage.noteText}</p>
          </div>
        </div>
      </ScreenLoad>
      <AdjustStockDialog state={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

/** What the page shows before its client screen has loaded: the heading and a skeleton */
export function AdjustmentsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {adjustmentsPage.title}
      </h1>
      <ListSkeleton />
    </div>
  );
}
