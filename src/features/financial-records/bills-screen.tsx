"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownIcon, ArrowUpIcon, DownloadIcon, FileTextIcon, PlusIcon, SearchXIcon, UploadIcon } from "lucide-react";
import { notify } from "@/components/shared/toaster";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { BranchFilter } from "@/components/shared/branch-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { displayedStatus, TODAY } from "@/lib/finance-figures";
import { BillCard, BillTableRow } from "./bill-row";
import { billEmpty, billsPage, fill, labels, answers } from "./content";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { BILL_TABS, billView, type BillTab } from "./queries";
import { downloadCsv } from "./export";
import { BILLS_CSV_HEADER } from "./financial-service";
import { useViewer } from "./use-viewer";
import { getSuppliersAction, listBillsAction } from "./actions";
import type { BillListRow } from "@/lib/types/bills";

const TAB_LABELS: Record<BillTab, string> = {
  all: billsPage.tabAll,
  draft: billsPage.tabDraft,
  open: billsPage.tabOpen,
  partially_paid: billsPage.tabPartiallyPaid,
  overdue: billsPage.tabOverdue,
  paid: billsPage.tabPaid,
  cancelled: billsPage.tabCancelled,
};

export function BillsScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = billView(view.params);
  const viewer = useViewer(current.branch);
  const { rows: stored } = useFinanceRows();
  const rows = stored;
  const [remoteBills, setRemoteBills] = useState<BillListRow[]>([]);
  const [remoteTotal, setRemoteTotal] = useState(0);
  const [supplierNames, setSupplierNames] = useState<string[]>([]);
  const [loadResult, setLoadResult] = useState<{
    key: string;
    attempt: number;
    state: LoadState;
    error?: { code: string; status: number; message: string };
    supplierFilterUnavailable?: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const requestKey = JSON.stringify([current.q, current.tab, current.supplier, current.branch, current.from, current.to, current.page, current.page_size, current.sort, viewer.scope.locked, viewer.scope.branch_id]);

  useEffect(() => {
    let active = true;
    if (viewer.user) {
      void Promise.allSettled([listBillsAction({
        search: current.q.trim() || undefined,
        status: current.tab !== "all" ? current.tab.toUpperCase().replace("-", "_") : undefined,
        supplier: current.supplier || undefined,
        branch_id: viewer.scope.locked ? (viewer.scope.branch_id ?? undefined) : (current.branch ?? undefined),
        from: current.from ?? undefined,
        to: current.to ?? undefined,
        page: current.page ? Number(current.page) : undefined,
        size: current.page_size ? Number(current.page_size) : 8,
        sort: current.sort === "oldest" ? "oldest" : "newest",
      }), getSuppliersAction()]).then(([billsResult, suppliersResult]) => {
        if (!active) return;
        if (billsResult.status === "rejected") {
          setLoadResult({ key: requestKey, attempt, state: "error", error: { code: "UNEXPECTED_ERROR", status: 0, message: "The bills request could not be completed." } });
          return;
        }
        const res = billsResult.value;
        if (!res.ok) {
          setLoadResult({ key: requestKey, attempt, state: "error", error: { code: res.code, status: res.status, message: res.message } });
          return;
        }
        setRemoteBills(res.data.bills);
        setRemoteTotal(res.data.total);
        const suppliersRes = suppliersResult.status === "fulfilled" ? suppliersResult.value : null;
        if (suppliersRes?.ok) {
          setSupplierNames(suppliersRes.data.map((row) => row.supplier_name));
        } else {
          setSupplierNames([]);
        }
        setLoadResult({ key: requestKey, attempt, state: "ready", supplierFilterUnavailable: !suppliersRes?.ok });
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, viewer.scope.locked, viewer.scope.branch_id, current.q, current.tab, current.supplier, current.branch, current.from, current.to, current.page, current.page_size, current.sort, attempt, requestKey]);

  const currentLoad = loadResult?.key === requestKey && loadResult.attempt === attempt ? loadResult : null;
  const loadErrorHint = currentLoad?.error
    ? currentLoad.error.code === "UNEXPECTED_ERROR"
      ? `Bills response could not be processed: ${currentLoad.error.message}. ${answers.loadFailedText}`
      : `Bills API request failed (${currentLoad.error.code}${currentLoad.error.status > 0 ? `, HTTP ${currentLoad.error.status}` : ""}): ${currentLoad.error.message}. ${answers.loadFailedText}`
    : answers.loadFailedText;

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={billsPage.heading}
        subtitle={viewer.ready ? (viewer.scope.locked ? fill(billsPage.managerSubtitle, { branch: viewer.ownBranch?.branch_name ?? "" }) : billsPage.subtitle) : undefined}
        actions={
          <>
            <Link href="/financial-records/bills/upload" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
              <UploadIcon aria-hidden="true" />
              {billsPage.upload}
            </Link>
            <Link href="/financial-records/bills/new" className={cn(buttonVariants(), "h-10 px-4")}>
              <PlusIcon aria-hidden="true" />
              {billsPage.create}
            </Link>
          </>
        }
      />

      {viewer.ready && currentLoad?.state === "ready" && currentLoad.supplierFilterUnavailable ? (
        <p role="status" className="text-sm text-muted-foreground">{billsPage.supplierFilterUnavailable}</p>
      ) : null}

      <ScreenLoad
        state={viewer.ready ? currentLoad?.state ?? "loading" : "loading"}
        skeleton={<ListSkeleton cards={4} />}
        errorText={answers.loadFailed}
        errorHint={loadErrorHint}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          setAttempt((count) => count + 1);
        }}
      >
        {viewer.user ? <BillsPanel rows={rows} bills={remoteBills} total={remoteTotal} suppliers={supplierNames} viewer={viewer} view={view} current={current} /> : null}
      </ScreenLoad>
    </div>
  );
}

function BillsPanel({
  rows,
  bills,
  total,
  suppliers,
  viewer,
  view,
  current,
}: {
  rows: ReturnType<typeof useFinanceRows>["rows"];
  bills: BillListRow[];
  total: number;
  suppliers: string[];
  viewer: ReturnType<typeof useViewer>;
  view: ReturnType<typeof useView>;
  current: ReturnType<typeof billView>;
}) {
  const [exporting, setExporting] = useState(false);
  const categoryName = (id: string | null | undefined) => rows.categories.find((category) => category.category_id === id)?.category_name ?? labels.dash;
  const branchName = (id: string) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? labels.dash;
  const localFilters = current.supplier !== null || current.from !== null || current.to !== null;
  const filteredBills = bills.filter((bill) =>
    (current.supplier === null || bill.supplier_name === current.supplier) &&
    (current.from === null || (bill.bill_date ?? "") >= current.from) &&
    (current.to === null || (bill.bill_date ?? "") <= current.to),
  );
  const pageSize = Number(current.page_size ?? 8);
  const pageNumber = Number(current.page ?? 1);
  const pageBills = localFilters ? filteredBills.slice((pageNumber - 1) * pageSize, pageNumber * pageSize) : filteredBills;
  const noData = total === 0 && current.q.trim() === "" && current.supplier === null && current.from === null && current.to === null;
  const searching = current.q.trim() !== "";
  const filtering = current.supplier !== null || current.from !== null || current.to !== null;
  const showBranch = !viewer.scope.locked;
  const page = { total, page: Number(current.page ?? 1), page_size: Number(current.page_size ?? 8) };

  const supplierOptions = [{ value: "", label: billsPage.allSuppliers }, ...suppliers.map((supplier_name) => ({ value: supplier_name, label: supplier_name }))];
  const supplierLabel = supplierOptions.find((option) => option.value === (current.supplier ?? ""))?.label ?? billsPage.allSuppliers;

  const empty = (() => {
    if (searching) return { ...{ title: billEmpty.search.title, text: fill(billEmpty.search.text, { search: current.q.trim() }) }, action: labels.clearSearch, onAction: () => view.set({ q: null }) };
    if (current.tab !== "all" && !filtering) return { ...billEmpty[current.tab], action: labels.showAll, onAction: () => view.set({ status: null }) };
    return { ...billEmpty.filters, action: billsPage.clear, onAction: () => view.set({ supplier: null, from: null, to: null, status: null }) };
  })();

  return (
    <>
      <section className="rounded-xl border bg-card">
        {noData ? (
          // The page header already has both buttons: the empty state points to them rather than repeating them
          <EmptyState icon={<FileTextIcon />} title={billEmpty.noBills.title} text={billEmpty.noBills.text} />
        ) : (
          <Tabs value={current.tab} onValueChange={(next) => view.set({ status: next === "all" ? null : String(next) })}>
            <TabsList variant="line" aria-label={billsPage.tabs} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b px-4">
              {BILL_TABS.map((tab) => (
                <TabsTrigger key={tab} value={tab} className="h-10! flex-none px-3 data-active:text-primary">
                  {TAB_LABELS[tab]}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value={current.tab}>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={billsPage.search} q={current.q} onSearch={view.setSearch} />
                <FilterMenu
                  triggerLabel={fill(billsPage.supplier, { supplier: supplierLabel })}
                  value={current.supplier ?? ""}
                  options={supplierOptions}
                  onChange={(supplier) => view.set({ supplier: supplier === "" ? null : supplier })}
                />
                {showBranch ? (
                  <BranchFilter
                    branches={viewer.branches}
                    value={current.branch}
                    onChange={(branch) => view.set({ branch })}
                    labels={{ allBranches: labels.allBranches, branchFilter: labels.branchFilter, showInactive: labels.showInactive }}
                  />
                ) : null}
                <DateRangeFilter
                  from={current.from}
                  to={current.to}
                  onApply={(range) => view.set({ from: range.from, to: range.to })}
                  labels={{ trigger: billsPage.dateRange, from: billsPage.from, to: billsPage.to, apply: billsPage.apply, clear: billsPage.clear }}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 gap-2 px-3 sm:ml-auto"
                  disabled={exporting}
                  onClick={() => {
                    setExporting(true);
                    void listBillsAction({
                      search: current.q.trim() || undefined,
                      status: current.tab !== "all" ? current.tab.toUpperCase().replace("-", "_") : undefined,
                      supplier: current.supplier || undefined,
                      branch_id: viewer.scope.locked ? (viewer.scope.branch_id ?? undefined) : (current.branch ?? undefined),
                      from: current.from ?? undefined,
                      to: current.to ?? undefined,
                      size: 100,
                      sort: current.sort === "oldest" ? "oldest" : "newest",
                      all_pages: true,
                    }).then((result) => {
                      if (!result.ok) throw new Error(result.message);
                      const header = showBranch ? BILLS_CSV_HEADER : BILLS_CSV_HEADER.slice(0, -1);
                      const exportRows = result.data.bills.map((bill) => {
                        const row: (string | number | null)[] = [
                          bill.bill_number ?? billsPage.draftBill,
                          bill.supplier_name,
                          categoryName(bill.category_id),
                          bill.bill_date ?? "",
                          bill.due_date ?? "",
                          bill.total_amount,
                          bill.currency,
                          bill.balance_due,
                          displayedStatus(bill),
                        ];
                        if (showBranch) row.push(branchName(bill.branch_id));
                        return row;
                      });
                      downloadCsv(`bills-${TODAY}.csv`, header, exportRows);
                    }).catch(() => {
                      // A failed server action's error text is a framework message, not for the user
                      notify({ title: answers.exportFailed, tone: "error" });
                    }).finally(() => setExporting(false));
                  }}
                >
                  <DownloadIcon aria-hidden="true" />
                  {exporting ? "Preparing export…" : billsPage.export}
                </Button>
              </div>

              {total === 0 ? (
                <EmptyState icon={<SearchXIcon />} title={empty.title} text={empty.text}>
                  <Button type="button" variant="outline" className="h-10 px-4" onClick={empty.onAction}>
                    {empty.action}
                  </Button>
                </EmptyState>
              ) : (
                <>
                  <div className="hidden md:block">
                    <Table className="min-w-[64rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col" aria-sort={current.sort === "newest" ? "descending" : "ascending"}>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 font-medium"
                              aria-label={current.sort === "newest" ? billsPage.sortNewest : billsPage.sortOldest}
                              onClick={() => view.set({ sort: current.sort === "newest" ? "oldest" : null })}
                            >
                              {billsPage.columnBill}
                              {current.sort === "newest" ? <ArrowDownIcon aria-hidden="true" className="size-3.5" /> : <ArrowUpIcon aria-hidden="true" className="size-3.5" />}
                            </button>
                          </TableHead>
                          <TableHead scope="col">{billsPage.columnSupplier}</TableHead>
                          <TableHead scope="col">{billsPage.columnBillDate}</TableHead>
                          <TableHead scope="col">{billsPage.columnDue}</TableHead>
                          <TableHead scope="col" className="text-right">
                            {billsPage.columnTotal}
                          </TableHead>
                          <TableHead scope="col" className="text-right">
                            {billsPage.columnBalance}
                          </TableHead>
                          <TableHead scope="col">{billsPage.columnStatus}</TableHead>
                          {showBranch ? <TableHead scope="col">{billsPage.columnBranch}</TableHead> : null}
                          <TableHead className="w-12" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pageBills.map((bill) => (
                          <BillTableRow key={bill.bill_id} bill={bill} category={categoryName(bill.category_id)} branch={branchName(bill.branch_id)} showBranch={showBranch} canCancel={viewer.canCancelBill} />
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y md:hidden">
                    {pageBills.map((bill) => (
                      <BillCard key={bill.bill_id} bill={bill} category={categoryName(bill.category_id)} branch={branchName(bill.branch_id)} showBranch={showBranch} canCancel={viewer.canCancelBill} />
                    ))}
                  </ul>
                  <ListFooter
                    page={page}
                    showing={billsPage.showing}
                    labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                    onPageChange={view.setPage}
                  />
                </>
              )}
            </TabsContent>
          </Tabs>
        )}
      </section>
    </>
  );
}

/** What the page shows before its client screen has loaded: the heading and a same-shape skeleton */
export function BillsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {billsPage.heading}
      </h1>
      <ListSkeleton cards={4} />
    </div>
  );
}
