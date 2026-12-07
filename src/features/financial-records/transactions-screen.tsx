"use client";

import { useState } from "react";
import { ArrowLeftRightIcon, SearchXIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { BranchFilter } from "@/components/shared/branch-filter";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { accountLabel } from "./account-picker";
import { answers, billsPage, fill, labels, transactionsPage } from "./content";
import { DateRangeFilter } from "@/components/shared/date-range-filter";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { TRANSACTION_TABS, transactionView, type TransactionTab } from "./queries";
import { getAccounts, listTransactions } from "./financial-service";
import { TransactionPanel } from "./transaction-panel";
import { TransactionCard, TransactionTableRow } from "./transaction-row";
import { useViewer } from "./use-viewer";
import { useBankingRows } from "@/features/banking/banking-rows-provider";

const TAB_LABELS: Record<TransactionTab, string> = { all: transactionsPage.tabAll, in: transactionsPage.tabIn, out: transactionsPage.tabOut };

export function TransactionsScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = transactionView(view.params);
  const viewer = useViewer(current.branch);
  const { rows: stored } = useFinanceRows();
  const rows = stored;
  const banking = useBankingRows();
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader title={transactionsPage.heading} subtitle={viewer.ready ? (viewer.scope.locked ? fill(transactionsPage.subtitleManager, { branch: viewer.ownBranch?.branch_name ?? "" }) : transactionsPage.subtitle) : undefined} />
      <ScreenLoad
        state={!viewer.ready || banking.load === "loading" ? "loading" : banking.load}
        skeleton={<ListSkeleton />}
        errorText={answers.loadFailed}
        errorHint={banking.loadStatus
          ? `Banking API requests failed (HTTP ${banking.loadStatus}). ${answers.loadFailedText}`
          : `Bank accounts and transactions could not be loaded. ${answers.loadFailedText}`}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          banking.reload();
        }}
      >
        {viewer.user ? <TransactionsPanel rows={rows} viewer={viewer} view={view} current={current} onOpen={setOpened} /> : null}
      </ScreenLoad>
      <TransactionPanel id={opened} onClose={() => setOpened(null)} />
    </div>
  );
}

function TransactionsPanel({ rows, viewer, view, current, onOpen }: { rows: ReturnType<typeof useFinanceRows>["rows"]; viewer: ReturnType<typeof useViewer>; view: ReturnType<typeof useView>; current: ReturnType<typeof transactionView>; onOpen: (id: string) => void }) {
  const caller = { user: viewer.user! };
  const answer = listTransactions(rows, caller, current).data!;
  const accounts = getAccounts(rows, caller, { include_inactive: true }).data!.items;
  const noData = rows.transactions.filter((t) => viewer.scope.branch_id === null || t.branch_id === viewer.scope.branch_id).length === 0;
  const searching = current.q.trim() !== "";
  const filtering = current.category !== null || current.account !== null || current.from !== null || current.to !== null;
  const showBranch = !viewer.scope.locked;
  const categoryName = (id: string | null | undefined) => rows.categories.find((category) => category.category_id === id)?.category_name ?? labels.dash;
  const accountName = (id: string | null | undefined) => {
    const account = accounts.find((row) => row.financial_account_id === id) ?? rows.accounts.find((row) => row.financial_account_id === id);
    return account ? accountLabel(account) : labels.dash;
  };
  const branchName = (id: string | null | undefined) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? labels.dash;

  const categoryOptions = [{ value: "", label: transactionsPage.allCategories }, ...[...rows.categories].sort((a, b) => a.category_name.localeCompare(b.category_name, "en")).map((category) => ({ value: category.category_id, label: category.category_name }))];
  const accountOptions = [{ value: "", label: transactionsPage.allAccounts }, ...accounts.map((account) => ({ value: account.financial_account_id, label: accountLabel(account) }))];
  const categoryText = categoryOptions.find((option) => option.value === (current.category ?? ""))?.label ?? transactionsPage.allCategories;
  const accountText = accountOptions.find((option) => option.value === (current.account ?? ""))?.label ?? transactionsPage.allAccounts;

  const empty = (() => {
    if (searching) return { title: transactionsPage.noSearch.title, text: fill(transactionsPage.noSearch.text, { search: current.q.trim() }), action: labels.clearSearch, onAction: () => view.set({ q: null }) };
    if (current.tab !== "all" && !filtering) return { ...(current.tab === "in" ? transactionsPage.noIn : transactionsPage.noOut), action: labels.showAll, onAction: () => view.set({ status: null }) };
    return { ...transactionsPage.noFilters, action: billsPage.clear, onAction: () => view.set({ category: null, account: null, from: null, to: null, status: null }) };
  })();

  return (
    <section className="rounded-xl border bg-card">
      {noData ? (
        <EmptyState icon={<ArrowLeftRightIcon />} title={transactionsPage.noTransactions.title} text={transactionsPage.noTransactions.text} />
      ) : (
        <Tabs value={current.tab} onValueChange={(next) => view.set({ status: next === "all" ? null : String(next) })}>
          <TabsList variant="line" aria-label={transactionsPage.tabs} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b px-4">
            {TRANSACTION_TABS.map((tab) => (
              <TabsTrigger key={tab} value={tab} className="h-10! flex-none px-3 data-active:text-primary">
                {TAB_LABELS[tab]} <span className="font-numeric tabular-nums text-muted-foreground">{answer.counts[tab]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={current.tab}>
            <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
              <SearchBox label={transactionsPage.search} q={current.q} onSearch={view.setSearch} />
              <FilterMenu triggerLabel={fill(transactionsPage.category, { category: categoryText })} value={current.category ?? ""} options={categoryOptions} onChange={(category) => view.set({ category: category === "" ? null : category })} />
              <FilterMenu triggerLabel={fill(transactionsPage.account, { account: accountText })} value={current.account ?? ""} options={accountOptions} onChange={(account) => view.set({ account: account === "" ? null : account })} />
              {showBranch ? (
                <BranchFilter branches={viewer.branches} value={current.branch} onChange={(branch) => view.set({ branch })} labels={{ allBranches: labels.allBranches, branchFilter: labels.branchFilter, showInactive: labels.showInactive }} />
              ) : null}
              <DateRangeFilter from={current.from} to={current.to} onApply={(range) => view.set({ from: range.from, to: range.to })} labels={{ trigger: transactionsPage.dateRange, from: billsPage.from, to: billsPage.to, apply: billsPage.apply, clear: billsPage.clear }} />
            </div>
            {answer.total === 0 ? (
              <EmptyState icon={<SearchXIcon />} title={empty.title} text={empty.text}>
                <Button type="button" variant="outline" className="h-10 px-4" onClick={empty.onAction}>
                  {empty.action}
                </Button>
              </EmptyState>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table className="min-w-[60rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                    <TableHeader>
                      <TableRow>
                        <TableHead scope="col">{transactionsPage.columnDate}</TableHead>
                        <TableHead scope="col">{transactionsPage.columnTransaction}</TableHead>
                        <TableHead scope="col">{transactionsPage.columnAccount}</TableHead>
                        <TableHead scope="col">{transactionsPage.columnCategory}</TableHead>
                        <TableHead scope="col">{transactionsPage.columnReconciliation}</TableHead>
                        <TableHead scope="col" className="text-right">
                          {transactionsPage.columnAmount}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {answer.items.map((transaction) => (
                        <TransactionTableRow key={transaction.transaction_id} transaction={transaction} category={categoryName(transaction.category_id)} account={accountName(transaction.financial_account_id)} branch={branchName(transaction.branch_id)} showBranch={showBranch} onOpen={onOpen} />
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <ul className="divide-y md:hidden">
                  {answer.items.map((transaction) => (
                    <TransactionCard key={transaction.transaction_id} transaction={transaction} category={categoryName(transaction.category_id)} account={accountName(transaction.financial_account_id)} branch={branchName(transaction.branch_id)} showBranch={showBranch} onOpen={onOpen} />
                  ))}
                </ul>
                <ListFooter page={{ total: answer.total, page: answer.page, page_size: answer.page_size }} showing={transactionsPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
              </>
            )}
          </TabsContent>
        </Tabs>
      )}
    </section>
  );
}

export function TransactionsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {transactionsPage.heading}
      </h1>
      <ListSkeleton />
    </div>
  );
}
