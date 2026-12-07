"use client";

import Link from "next/link";
import { PackageIcon, PlusIcon, SearchXIcon, SlidersHorizontalIcon, UploadIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad } from "@/components/shared/screen-load";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { BranchFilter } from "@/components/shared/branch-filter";
import { answers, branchFilterLabels, categoriesTab, emptyStates, fill, itemsPage, labels, noFilterMatch, noMatch, stockTab, unitsTab } from "./content";
import { AdjustStockDialog, type AdjustState } from "./adjust-stock-dialog";
import { StockTab } from "./stock-tab";
import { ItemCards } from "./item-cards";
import { DeactivateItemDialog } from "./deactivate-item-dialog";
import { ItemCard, ItemTableRow } from "./item-row";
import { NameDialog, type NameDialogState, type NameKind } from "./name-dialog";
import { NameTab } from "./name-tab";
import { useItemRows } from "./item-rows-provider";
import { ListSkeleton } from "./list-skeleton";
import { itemCardFigures, itemView, queryItems, type ActiveFilter, type SourceFilter } from "./queries";
import { SearchBox } from "@/components/shared/search-box";
import { useItemActions, type ItemActionsController } from "./use-item-actions";
import { useViewer } from "./use-viewer";

export type ItemsTab = "items" | "stock" | "categories" | "units";
const TABS: readonly ItemsTab[] = ["items", "stock", "categories", "units"];
export const tabOf = (value: string | null): ItemsTab => TABS.find((tab) => tab === value) ?? "items";

export function ItemsScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const tab = tabOf(view.params.get("tab"));
  const current = itemView(view.params);
  const viewer = useViewer(current.branch);
  const { rows, load, reload } = useItemRows();
  const actions = useItemActions();
  const [nameDialog, setNameDialog] = useTransientDialog<NameDialogState>(null);
  const [adjusting, setAdjusting] = useTransientDialog<AdjustState>(null);

  const tabLabels: Record<ItemsTab, string> = { items: itemsPage.tabItems, stock: itemsPage.tabStock, categories: itemsPage.tabCategories, units: itemsPage.tabUnits };

  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
            {itemsPage.title}
          </h1>
          {viewer.ready ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {viewer.scope.locked ? fill(itemsPage.subtitleManager, { branch_name: viewer.ownBranch?.branch_name ?? "" }) : itemsPage.subtitle}
            </p>
          ) : null}
        </div>
        {tab === "stock" && viewer.ready ? (
          <Button type="button" className="h-10 px-4" onClick={(event) => setAdjusting({ branch_id: viewer.scope.branch_id ?? view.params.get("branch") ?? undefined, opener: event.currentTarget })}>
            <SlidersHorizontalIcon aria-hidden="true" />
            {stockTab.adjust}
          </Button>
        ) : viewer.canWriteCatalog ? (
          <div className="flex flex-wrap gap-2">
            {tab === "items" ? (
              <>
                <Link href="/items/import" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
                  <UploadIcon aria-hidden="true" />
                  {itemsPage.importItems}
                </Link>
                <Link href="/items/new" className={cn(buttonVariants(), "h-10 px-4")}>
                  <PlusIcon aria-hidden="true" />
                  {itemsPage.addItem}
                </Link>
              </>
            ) : (
              <Button type="button" className="h-10 px-4" onClick={(event) => setNameDialog({ kind: tab as NameKind, id: null, opener: event.currentTarget })}>
                <PlusIcon aria-hidden="true" />
                {tab === "categories" ? categoriesTab.add : unitsTab.add}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      <ScreenLoad
        state={viewer.ready ? load : "loading"}
        skeleton={<ListSkeleton cards={4} />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          void reload();
        }}
      >
        <Tabs value={tab} onValueChange={(next) => view.set({ tab: next === "items" ? null : String(next), q: null, category: null, status: null, source: null, level: null, page: null })}>
          <TabsList variant="line" aria-label={itemsPage.tabs} className="h-10! w-full justify-start gap-2 border-b">
            {TABS.map((value) => (
              <TabsTrigger key={value} value={value} className="h-10! flex-none px-3 data-active:text-primary">
                {tabLabels[value]}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value="items" className="flex flex-col gap-6 pt-4">
            <ItemsPanel rows={rows} viewer={viewer} view={view} current={current} actions={actions} />
          </TabsContent>
          <TabsContent value="stock" className="flex flex-col gap-4 pt-4">
            <StockTab rows={rows} viewer={viewer} view={view} onAdjust={(item_id, branch_id, opener) => setAdjusting({ item_id, branch_id, opener })} />
          </TabsContent>
          <TabsContent value="categories" className="flex flex-col gap-4 pt-4">
            <NameTab kind="categories" view={view} canWrite={viewer.canWriteCatalog} onEdit={(id, opener) => setNameDialog({ kind: "categories", id, opener })} />
          </TabsContent>
          <TabsContent value="units" className="flex flex-col gap-4 pt-4">
            <NameTab kind="units" view={view} canWrite={viewer.canWriteCatalog} onEdit={(id, opener) => setNameDialog({ kind: "units", id, opener })} />
          </TabsContent>
        </Tabs>
      </ScreenLoad>
      <DeactivateItemDialog controller={actions} />
      <NameDialog state={nameDialog} onClose={() => setNameDialog(null)} />
      <AdjustStockDialog state={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

function ItemsPanel({
  rows,
  viewer,
  view,
  current,
  actions,
}: {
  actions: ItemActionsController;
  rows: ReturnType<typeof useItemRows>["rows"];
  viewer: ReturnType<typeof useViewer>;
  view: ReturnType<typeof useView>;
  current: ReturnType<typeof itemView>;
}) {
  const scopeBranch = viewer.scope.branch_id;
  const figures = itemCardFigures(rows, scopeBranch);
  const page = queryItems(rows, current, scopeBranch);
  const noData = rows.items.length === 0;
  const searching = current.q.trim() !== "";

  const statusOptions: { value: ActiveFilter; label: string }[] = [
    { value: "all", label: itemsPage.statusAll },
    { value: "active", label: itemsPage.statusActive },
    { value: "inactive", label: itemsPage.statusInactive },
  ];
  const statusLabel = statusOptions.find((option) => option.value === current.status)?.label ?? itemsPage.statusAll;
  const sourceOptions: { value: SourceFilter; label: string }[] = [
    { value: "all", label: itemsPage.sourceAll },
    { value: "SHOPIFY", label: itemsPage.sourceShopify },
    { value: "MANUAL", label: itemsPage.sourceManual },
  ];
  const sourceLabel = sourceOptions.find((option) => option.value === current.source)?.label ?? itemsPage.sourceAll;
  const categoryOptions = [
    { value: "", label: itemsPage.categoryAll },
    ...rows.item_categories.map((category) => ({ value: category.item_category_id, label: category.item_category_name })),
  ];
  const categoryLabel = categoryOptions.find((option) => option.value === (current.category ?? ""))?.label ?? itemsPage.categoryAll;

  return (
    <>
      <ItemCards figures={figures} />
      <section className="rounded-xl border bg-card">
        {noData ? (
          // The page header has Import items and Add item for those who can use them: no second copy here
          <EmptyState icon={<PackageIcon />} title={emptyStates.noItems.title} text={viewer.canWriteCatalog ? emptyStates.noItems.text : undefined} />
        ) : (
          <>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
              <SearchBox label={itemsPage.searchItems} q={current.q} onSearch={view.setSearch} />
              {viewer.scope.locked ? null : <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} labels={branchFilterLabels} />}
              <FilterMenu
                triggerLabel={fill(itemsPage.category, { category: categoryLabel })}
                value={current.category ?? ""}
                options={categoryOptions}
                onChange={(category) => view.set({ category: category === "" ? null : category })}
              />
              <FilterMenu
                triggerLabel={fill(itemsPage.status, { status: statusLabel })}
                value={current.status}
                options={statusOptions}
                onChange={(status) => view.set({ status: status === "all" ? null : status })}
              />
              <FilterMenu
                triggerLabel={fill(itemsPage.source, { source: sourceLabel })}
                value={current.source}
                options={sourceOptions}
                onChange={(source) => view.set({ source: source === "all" ? null : source })}
              />
            </div>

            {page.total === 0 ? (
              <EmptyState
                icon={<SearchXIcon />}
                title={searching ? fill(noMatch.items.title, { search: current.q.trim() }) : noFilterMatch.items.title}
                text={searching ? noMatch.items.text : undefined}
              >
                <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set(searching ? { q: null } : { category: null, status: null, source: null })}>
                  {searching ? noMatch.items.clear : noFilterMatch.items.clear}
                </Button>
              </EmptyState>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table className="min-w-[60rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">{itemsPage.columnItem}</TableHead>
                        <TableHead scope="col" className="text-right">
                          {itemsPage.columnCost}
                        </TableHead>
                        <TableHead scope="col" className="text-right">
                          {itemsPage.columnPrice}
                        </TableHead>
                        <TableHead scope="col" className="text-right">
                          {itemsPage.columnMargin}
                        </TableHead>
                        <TableHead scope="col" className="text-right">
                          {scopeBranch === null ? itemsPage.columnTotalStock : itemsPage.columnStock}
                        </TableHead>
                        <TableHead scope="col">{itemsPage.columnStockStatus}</TableHead>
                        <TableHead scope="col">{itemsPage.columnStatus}</TableHead>
                        {viewer.canWriteCatalog ? <TableHead className="w-12" /> : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {page.rows.map((row) => (
                        <ItemTableRow key={row.item.item_id} row={row} canWrite={viewer.canWriteCatalog} onAction={(action, target, trigger) => actions.request(action, target.item, trigger)} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <ul className="divide-y md:hidden">
                  {page.rows.map((row) => (
                    <ItemCard key={row.item.item_id} row={row} canWrite={viewer.canWriteCatalog} onAction={(action, target, trigger) => actions.request(action, target.item, trigger)} />
                  ))}
                </ul>
                <ListFooter
                  page={page}
                  showing={itemsPage.showing}
                  labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                  onPageChange={view.setPage}
                />
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}

/** What the page shows before its client screen has loaded: the heading and a same-shape skeleton */
export function ItemsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {itemsPage.title}
      </h1>
      <ListSkeleton cards={4} />
    </div>
  );
}
