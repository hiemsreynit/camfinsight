"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PencilLineIcon, ReceiptTextIcon, SearchXIcon, UploadIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { orderBranches } from "@/lib/branch-helpers";
import { accountLabel } from "./account-picker";
import { listAccountsAction, listFinancialCategoriesAction, listReceiptsAction } from "./actions";
import { answers, billsPage, fill, labels, receiptsPage } from "./content";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { RECEIPT_TABS, receiptView, type ReceiptTab } from "./queries";
import { ReceiptCardsRow } from "./receipt-cards";
import { ReceiptCard, ReceiptTableRow } from "./receipt-row";
import { pageToShow } from "./receipt-state";
import { useRemote } from "./use-remote";
import { useViewer } from "./use-viewer";

// /financial-records/receipts: the title and its two ways in, the four cards, the status tabs, the filters and a page
// of 20, newest first. The view is in the URL. The cards and the table are read apart (each with its own skeleton and
// retry), and nothing is filtered here by role: the list comes scoped from the server, and the Owner alone gets the
// branch column and the branch filter.
const TAB_LABELS: Record<ReceiptTab, string> = { all: receiptsPage.tabAll, needs_review: receiptsPage.tabNeedsReview, possible_duplicate: receiptsPage.tabPossibleDuplicate, posted: receiptsPage.tabPosted };
const PAGE_SIZE = 20;

export function ReceiptsScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = receiptView(view.params);
  const viewer = useViewer(current.branch);
  const owner = viewer.ready && !viewer.scope.locked;
  // A Manager sends no branch: the server uses theirs, and refuses another (the web never filters scope itself)
  const branchId = owner ? current.branch : null;
  const requestedPage = Math.max(1, Number(current.page) || 1);
  // `page=-1` or `page=abc` is page 1. A page past the end is sent as asked, then the URL moves to the last page (below)
  const page = requestedPage;

  const requestKey = JSON.stringify([current.q, current.tab, current.category, current.account, branchId, current.from, current.to, page]);
  const list = useRemote(
    requestKey,
    () =>
      listReceiptsAction({
        search: current.q.trim() || null,
        status: current.tab === "all" ? null : current.tab.toUpperCase(),
        businessCategoryId: current.category,
        financialAccountId: current.account,
        dateFrom: current.from,
        dateTo: current.to,
        branchId,
        page: page - 1,
        size: PAGE_SIZE,
      }),
    viewer.ready,
  );
  const categories = useRemote("categories", () => listFinancialCategoriesAction({ type: "EXPENSE" }), viewer.ready);
  const accounts = useRemote("accounts", () => listAccountsAction(), viewer.ready);

  const categoryOptions = [{ value: "", label: receiptsPage.allCategories }, ...(categories.data ?? []).map((category) => ({ value: category.category_id, label: category.category_name }))];
  const accountOptions = [{ value: "", label: receiptsPage.allAccounts }, ...(accounts.data ?? []).map((account) => ({ value: account.financial_account_id, label: accountLabel({ account_name: account.account_name, account_number_last4: null, currency: account.currency }) }))];
  const categoryText = categoryOptions.find((option) => option.value === (current.category ?? ""))?.label ?? receiptsPage.allCategories;
  const accountText = accountOptions.find((option) => option.value === (current.account ?? ""))?.label ?? receiptsPage.allAccounts;

  // Every branch of the business, a turned-off one too (its receipts are still there to see), marked as turned off
  const branchOptions = [{ value: "", label: labels.allBranches }, ...orderBranches(viewer.branches).map((branch) => ({ value: branch.branch_id, label: branch.is_active ? branch.branch_name : `${branch.branch_name} · ${receiptsPage.turnedOff}` }))];
  const branchText = branchOptions.find((option) => option.value === (current.branch ?? ""))?.label ?? labels.allBranches;

  const searching = current.q.trim() !== "";
  const filtering = current.category !== null || current.account !== null || current.from !== null || current.to !== null || branchId !== null;
  // While the next page loads, the last one stays under a skeleton, so the search box keeps what is being typed
  // A page past the end comes back with no rows and the real totals: the list moves to the last page
  const lastPage = list.data ? pageToShow(requestedPage - 1, list.data.total_pages) + 1 : requestedPage;
  const pastTheEnd = list.data !== null && list.data.items.length === 0 && lastPage !== requestedPage;
  const { setPage } = view;
  useEffect(() => {
    if (pastTheEnd) setPage(lastPage);
  }, [pastTheEnd, lastPage, setPage]);
  const shown = list.data ?? list.stale;
  const refreshing = (list.state === "loading" && shown !== null) || pastTheEnd;
  const items = shown?.items ?? [];
  const total = shown?.total_elements ?? 0;
  const noData = total === 0 && !searching && !filtering && current.tab === "all";
  const showBranch = owner;

  const empty = (() => {
    if (searching) return { title: receiptsPage.noSearch.title, text: fill(receiptsPage.noSearch.text, { search: current.q.trim() }), action: labels.clearSearch, onAction: () => view.set({ q: null }) };
    if (current.tab !== "all" && !filtering) return { ...receiptsPage.noTab, action: labels.showAll, onAction: () => view.set({ status: null }) };
    return { ...receiptsPage.noFilters, action: billsPage.clear, onAction: () => view.set({ category: null, account: null, branch: null, from: null, to: null, status: null }) };
  })();

  const errorHint = list.error
    ? list.error.code === "BRANCH_ACCESS_DENIED"
      ? list.error.message
      : list.error.message || answers.loadFailedText
    : answers.loadFailedText;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={receiptsPage.heading}
        subtitle={viewer.ready ? (viewer.scope.locked ? fill(receiptsPage.subtitleManager, { branch: viewer.ownBranch?.branch_name ?? "" }) : receiptsPage.subtitle) : undefined}
        actions={
          <>
            <Link href="/financial-records/receipts/new" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
              <PencilLineIcon aria-hidden="true" />
              {receiptsPage.typeIn}
            </Link>
            <Link href="/financial-records/receipts/upload" className={cn(buttonVariants(), "h-10 px-4")}>
              <UploadIcon aria-hidden="true" />
              {receiptsPage.upload}
            </Link>
          </>
        }
      />
      <ReceiptCardsRow branchId={branchId} enabled={viewer.ready} />
      <section className="rounded-xl border bg-card">
        <ScreenLoad
          state={!viewer.ready ? "loading" : refreshing ? "ready" : list.state}
          skeleton={<ListSkeleton rows={5} />}
          errorText={answers.loadFailed}
          errorHint={errorHint}
          retryLabel={labels.tryAgain}
          onRetry={list.reload}
        >
          {noData ? (
            // The page header already has both buttons: the empty state points to them rather than repeating them
            <EmptyState icon={<ReceiptTextIcon />} title={receiptsPage.noReceipts.title} text={receiptsPage.noReceipts.text} />
          ) : (
            <Tabs value={current.tab} onValueChange={(next) => view.set({ status: next === "all" ? null : String(next) })}>
              <TabsList variant="line" aria-label={receiptsPage.tabs} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b px-4">
                {RECEIPT_TABS.map((tab) => (
                  <TabsTrigger key={tab} value={tab} className="h-10! flex-none px-3 data-active:text-primary">
                    {TAB_LABELS[tab]}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value={current.tab}>
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                  <SearchBox label={receiptsPage.search} q={current.q} onSearch={view.setSearch} />
                  <FilterMenu triggerLabel={fill(receiptsPage.category, { category: categoryText })} value={current.category ?? ""} options={categoryOptions} onChange={(category) => view.set({ category: category === "" ? null : category })} />
                  <FilterMenu triggerLabel={fill(receiptsPage.paidFrom, { account: accountText })} value={current.account ?? ""} options={accountOptions} onChange={(account) => view.set({ account: account === "" ? null : account })} />
                  {showBranch ? (
                    <FilterMenu triggerLabel={fill(labels.branchFilter, { branch: branchText })} value={current.branch ?? ""} options={branchOptions} onChange={(branch) => view.set({ branch: branch === "" ? null : branch })} />
                  ) : null}
                  <DateRangeFilter from={current.from} to={current.to} onApply={(range) => view.set({ from: range.from, to: range.to })} labels={{ trigger: receiptsPage.dateRange, from: billsPage.from, to: billsPage.to, apply: billsPage.apply, clear: billsPage.clear }} />
                </div>
                {refreshing ? (
                  <div aria-busy="true" aria-label={labels.loading} className="flex flex-col gap-3 p-4">
                    {Array.from({ length: 5 }, (_, index) => (
                      <Skeleton key={index} className="h-10" />
                    ))}
                  </div>
                ) : total === 0 ? (
                  <EmptyState icon={<SearchXIcon />} title={empty.title} text={empty.text}>
                    <Button type="button" variant="outline" className="h-10 px-4" onClick={empty.onAction}>
                      {empty.action}
                    </Button>
                  </EmptyState>
                ) : (
                  <>
                    <div className="hidden md:block">
                      <Table className="min-w-[62rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                        <TableHeader>
                          <TableRow>
                            <TableHead scope="col">{receiptsPage.columnReceipt}</TableHead>
                            <TableHead scope="col">{receiptsPage.columnVendor}</TableHead>
                            <TableHead scope="col">{receiptsPage.columnDate}</TableHead>
                            <TableHead scope="col">{receiptsPage.columnCategory}</TableHead>
                            <TableHead scope="col">{receiptsPage.columnPaidFrom}</TableHead>
                            <TableHead scope="col" className="text-right">
                              {receiptsPage.columnAmount}
                            </TableHead>
                            <TableHead scope="col">{receiptsPage.columnStatus}</TableHead>
                            {showBranch ? <TableHead scope="col">{receiptsPage.columnBranch}</TableHead> : null}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {items.map((receipt) => (
                            <ReceiptTableRow key={receipt.receipt_id} receipt={receipt} showBranch={showBranch} />
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                    <ul className="divide-y md:hidden">
                      {items.map((receipt) => (
                        <ReceiptCard key={receipt.receipt_id} receipt={receipt} showBranch={showBranch} />
                      ))}
                    </ul>
                    <ListFooter page={{ total, page, page_size: PAGE_SIZE }} showing={receiptsPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
                  </>
                )}
              </TabsContent>
            </Tabs>
          )}
        </ScreenLoad>
      </section>
    </div>
  );
}

/** What the page shows before its client screen has loaded: the heading and a same-shape skeleton */
export function ReceiptsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {receiptsPage.heading}
      </h1>
      <ListSkeleton cards={4} />
    </div>
  );
}
