"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarIcon, ScaleIcon, SearchXIcon, XIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { ScreenLoad, type LoadState } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { accountOf } from "@/lib/finance-figures";
import { formatMonth } from "@/lib/format";
import { businessUserName } from "@/lib/business-rows";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { accountLabel } from "./account-picker";
import { answers, fill, labels, reconciliationPage, statusLabels } from "./content";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { RECON_PERIODS, RECON_TABS, reconView, type ReconRow, type ReconTab } from "./queries";
import { canPrepare, toneOf } from "./rules";
import { getAccounts, listReconciliations } from "./financial-service";
import { StartDialog } from "./start-dialog";
import { useViewer } from "./use-viewer";
import { listReconciliationsAction } from "./actions";
import { useBankingRows } from "@/features/banking/banking-rows-provider";

const TAB_LABELS: Record<ReconTab, string> = { all: reconciliationPage.tabAll, draft: reconciliationPage.tabDraft, submitted: reconciliationPage.tabSubmitted, returned: reconciliationPage.tabReturned, signed_off: reconciliationPage.tabSignedOff };
const EMPTY: Record<Exclude<ReconTab, "all">, { title: string; text: string }> = { draft: reconciliationPage.noDraft, submitted: reconciliationPage.noSubmitted, returned: reconciliationPage.noReturned, signed_off: reconciliationPage.noSignedOff };

export function ReconciliationScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const current = reconView(view.params);
  const viewer = useViewer(current.branch);
  const { rows: stored, update } = useFinanceRows();
  const { rows: businessRows } = useBusinessRows();
  const rows = stored;
  const banking = useBankingRows();
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [, setLoadFailure] = useState<{ code: string; status: number } | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [dialog, setDialog] = useTransientDialog(false);
  const requestKey = `${viewer.user?.user_id ?? "anonymous"}:${current.account ?? "all"}:${current.tab}:${attempt}`;

  useEffect(() => {
    let active = true;
    if (viewer.user) {
      void listReconciliationsAction({
        financialAccountId: current.account || undefined,
        status: current.tab !== "all" ? (current.tab === "draft" ? "IN_PROGRESS" : current.tab.toUpperCase()) : undefined,
      }).then((res) => {
        if (!active) return;
        setLoadedKey(requestKey);
        if (res.ok) {
          setLoadFailure(null);
          update((prev) => {
            const existingIds = new Set(res.data.reconciliations.map((r) => r.reconciliation_id));
            return {
              ...prev,
              reconciliations: [
                ...res.data.reconciliations,
                ...prev.reconciliations.filter((r) => !existingIds.has(r.reconciliation_id)),
              ],
            };
          });
          setLoadState("ready");
        } else {
          setLoadFailure({ code: res.code, status: res.status });
          setLoadState("error");
        }
      }).catch(() => {
        if (active) {
          setLoadedKey(requestKey);
          setLoadFailure({ code: "UNEXPECTED_ERROR", status: 0 });
          setLoadState("error");
        }
      });
    }
    return () => {
      active = false;
    };
  }, [viewer.user, current.account, current.tab, update, requestKey]);
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={reconciliationPage.heading}
        subtitle={labels.subtitle}
        actions={
          <>
            <Button type="button" className="h-10 gap-2 px-4" onClick={() => setDialog(true)}>
              <ScaleIcon aria-hidden="true" />
              {reconciliationPage.start}
            </Button>
          </>
        }
      />
      <ScreenLoad
        state={!viewer.ready || loadedKey !== requestKey || banking.load === "loading" ? "loading" : banking.load === "error" ? "error" : loadState}
        skeleton={<ListSkeleton rows={6} />}
        errorText={answers.loadFailed}
        errorHint={banking.load === "error"
          ? `The account details and reconciliation totals could not be loaded. ${answers.loadFailedText}`
          : answers.loadFailedText}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          if (banking.load === "error") banking.reload();
          setAttempt((value) => value + 1);
        }}
      >
        {viewer.user ? <Panel rows={rows} businessRows={businessRows} viewer={viewer} view={view} current={current} /> : null}
      </ScreenLoad>
      {dialog ? <StartDialog onClose={() => setDialog(false)} /> : null}
    </div>
  );
}

function Panel({ rows, businessRows, viewer, view, current }: { rows: ReturnType<typeof useFinanceRows>["rows"]; businessRows: ReturnType<typeof useBusinessRows>["rows"]; viewer: ReturnType<typeof useViewer>; view: ReturnType<typeof useView>; current: ReturnType<typeof reconView> }) {
  const caller = { user: viewer.user! };
  const answer = listReconciliations(rows, caller, current).data!;
  const accounts = getAccounts(rows, caller, { reconcilable: true }).data!.items;
  const owner = !viewer.scope.locked;
  const searching = current.q.trim() !== "";
  const noData = rows.reconciliations.length === 0;
  const branchName = (id: string | null | undefined) => viewer.branches.find((branch) => branch.branch_id === id)?.branch_name ?? labels.businessWide;

  const accountOptions = [{ value: "", label: reconciliationPage.allAccounts }, ...accounts.map((account) => ({ value: account.financial_account_id, label: accountLabel(account) }))];
  const accountText = accountOptions.find((option) => option.value === (current.account ?? ""))?.label ?? reconciliationPage.allAccounts;
  const branchOptions = [
    { value: "", label: labels.allBranches },
    { value: "business_wide", label: labels.businessWide },
    ...viewer.branches.filter((branch) => branch.is_active).map((branch) => ({ value: branch.branch_id, label: branch.branch_name })),
  ];
  const branchText = branchOptions.find((option) => option.value === (current.branch ?? ""))?.label ?? labels.allBranches;

  const banners = [...new Set(answer.unmatched_alert.map((alert) => alert.period_month))].map((period_month) => {
    const items = answer.unmatched_alert.filter((alert) => alert.period_month === period_month);
    const named = items.map((alert) => fill(alert.unmatched_count === 1 ? reconciliationPage.unmatchedBanner.itemOne : reconciliationPage.unmatchedBanner.item, { account: accountOf(rows, alert.financial_account_id)?.account_name ?? "", m: alert.unmatched_count }));
    return {
      period_month,
      total: items.reduce((sum, alert) => sum + alert.unmatched_count, 0),
      accounts: named.length > 1 ? `${named.slice(0, -1).join(", ")} ${reconciliationPage.unmatchedBanner.and} ${named.at(-1)}` : (named[0] ?? ""),
      first: items[0].reconciliation_id,
    };
  });

  const action = (row: ReconRow) => {
    const account = accountOf(rows, row.reconciliation.financial_account_id);
    const prepares = canPrepare(viewer.user, account);
    switch (row.reconciliation.status) {
      case "DRAFT":
        return prepares ? reconciliationPage.continue : reconciliationPage.view;
      case "RETURNED":
        return prepares ? reconciliationPage.fixAndResubmit : reconciliationPage.view;
      case "SUBMITTED":
        return viewer.canSignOff ? reconciliationPage.review : reconciliationPage.view;
      default:
        return reconciliationPage.view;
    }
  };

  const empty = (() => {
    if (searching) return { ...reconciliationPage.noSearch, text: fill(reconciliationPage.noSearch.text, { search: current.q.trim() }), action: labels.clearSearch, onAction: () => view.set({ q: null }) };
    if (current.tab !== "all" && current.account === null && !(owner && current.branch !== null)) return { ...EMPTY[current.tab], action: labels.showAll, onAction: () => view.set({ status: null }) };
    return { ...reconciliationPage.noFilters, action: labels.clearSearch.replace("search", "filters"), onAction: () => view.set({ account: null, branch: null, period: null, status: null }) };
  })();

  return (
    <>
      {banners.map((banner) => (
        <div key={banner.period_month} role="alert" data-slot="unmatched-banner" data-period={banner.period_month} className="flex flex-wrap items-start gap-3 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="font-medium">{fill(banner.total === 1 ? reconciliationPage.unmatchedBanner.titleOne : reconciliationPage.unmatchedBanner.title, { n: banner.total })}</p>
            <p>{fill(reconciliationPage.unmatchedBanner.text, { accounts: banner.accounts, period: formatMonth(banner.period_month) })}</p>
          </div>
          <Link href={`/financial-records/reconciliation/${banner.first}?tab=unmatched`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
            {reconciliationPage.unmatchedBanner.showLines}
          </Link>
        </div>
      ))}
      <section className="rounded-xl border bg-card">
        {noData ? (
          // The page header already has Start reconciliation: the empty state points to it rather than repeating it
          <EmptyState icon={<ScaleIcon />} title={reconciliationPage.noRows.title} text={reconciliationPage.noRows.text} />
        ) : (
          <Tabs value={current.tab} onValueChange={(next) => view.set({ status: next === "all" ? null : String(next) })}>
            <TabsList variant="line" aria-label={reconciliationPage.tabs} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b px-4">
              {RECON_TABS.map((tab) => (
                <TabsTrigger key={tab} value={tab} className="h-10! flex-none px-3 data-active:text-primary">
                  {TAB_LABELS[tab]} <span className="font-numeric tabular-nums text-muted-foreground">{answer.counts[tab]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value={current.tab}>
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
                <SearchBox label={reconciliationPage.search} q={current.q} onSearch={view.setSearch} />
                <FilterMenu triggerLabel={fill(reconciliationPage.account, { account: accountText })} value={current.account ?? ""} options={accountOptions} onChange={(account) => view.set({ account: account === "" ? null : account })} />
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" className="h-10 gap-2 border-primary/30 bg-accent px-3 text-accent-foreground" />}>
                    <CalendarIcon aria-hidden="true" className="size-4" />
                    <span className="truncate">{fill(reconciliationPage.period, { period: reconciliationPage.periods[current.period] })}</span>
                    {current.period !== "last_3_months" ? <XIcon aria-hidden="true" className="size-4" /> : null}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-48">
                    <DropdownMenuRadioGroup value={current.period} onValueChange={(next) => view.set({ period: next === "last_3_months" ? null : String(next) })}>
                      {RECON_PERIODS.map((period) => (
                        <DropdownMenuRadioItem key={period} value={period} closeOnClick className="h-10">
                          {reconciliationPage.periods[period]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
                {owner ? <FilterMenu triggerLabel={fill(labels.branchFilter, { branch: branchText })} value={current.branch ?? ""} options={branchOptions} onChange={(branch) => view.set({ branch: branch === "" ? null : branch })} /> : null}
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
                    <Table className="min-w-[56rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                      <TableHeader>
                        <TableRow>
                          <TableHead scope="col">{reconciliationPage.columnAccount}</TableHead>
                          <TableHead scope="col">{reconciliationPage.columnPeriod}</TableHead>
                          <TableHead scope="col">{reconciliationPage.columnUsedBy}</TableHead>
                          <TableHead scope="col">{reconciliationPage.columnPreparedBy}</TableHead>
                          <TableHead scope="col" className="text-right">{reconciliationPage.columnMatched}</TableHead>
                          <TableHead scope="col" className="text-right">{reconciliationPage.columnDifference}</TableHead>
                          <TableHead scope="col">{reconciliationPage.columnStatus}</TableHead>
                          <TableHead scope="col"><span className="sr-only">{reconciliationPage.columnAction}</span></TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {answer.items.map((item) => {
                          const rec = item.reconciliation;
                          const account = accountOf(rows, rec.financial_account_id);
                          return (
                            <TableRow key={rec.reconciliation_id} data-row={rec.reconciliation_id}>
                              <TableCell className="whitespace-normal font-medium wrap-anywhere">{account ? accountLabel(account) : labels.dash}</TableCell>
                              <TableCell className="whitespace-nowrap">{formatMonth(rec.period_month)}</TableCell>
                              <TableCell className="whitespace-normal wrap-anywhere">{account?.is_business_wide ? labels.businessWide : branchName(account?.branch_id)}</TableCell>
                              <TableCell className="whitespace-normal wrap-anywhere">{businessUserName(businessRows, rec.prepared_by)}</TableCell>
                              <TableCell className="text-right font-numeric tabular-nums">{fill(reconciliationPage.matchedOf, { matched: item.totals.lines_matched, total: item.totals.lines_total })}</TableCell>
                              <TableCell className="text-right"><Money amount={item.totals.difference} currency={account?.currency ?? "USD"} className={cn(item.totals.difference !== 0 && "text-chart-3")} /></TableCell>
                              <TableCell><StatusBadge tone={toneOf(rec.status)}>{statusLabels[rec.status]}</StatusBadge></TableCell>
                              <TableCell>
                                <Link href={`/financial-records/reconciliation/${rec.reconciliation_id}`} className={cn(buttonVariants({ variant: action(item) === reconciliationPage.view ? "ghost" : "outline" }), "h-10 px-3")}>
                                  {action(item)}
                                </Link>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="divide-y md:hidden">
                    {answer.items.map((item) => {
                      const rec = item.reconciliation;
                      const account = accountOf(rows, rec.financial_account_id);
                      return (
                        <li key={rec.reconciliation_id} data-row={rec.reconciliation_id} className="flex flex-col gap-3 p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 flex-col wrap-anywhere">
                              <span className="font-medium">{account ? accountLabel(account) : labels.dash}</span>
                              <span className="text-xs text-muted-foreground">{formatMonth(rec.period_month)}</span>
                            </div>
                            <StatusBadge tone={toneOf(rec.status)}>{statusLabels[rec.status]}</StatusBadge>
                          </div>
                          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                            <div><dt className="text-xs text-muted-foreground">{reconciliationPage.columnUsedBy}</dt><dd className="wrap-anywhere">{account?.is_business_wide ? labels.businessWide : branchName(account?.branch_id)}</dd></div>
                            <div><dt className="text-xs text-muted-foreground">{reconciliationPage.columnPreparedBy}</dt><dd className="wrap-anywhere">{businessUserName(businessRows, rec.prepared_by)}</dd></div>
                            <div><dt className="text-xs text-muted-foreground">{reconciliationPage.columnMatched}</dt><dd className="font-numeric tabular-nums">{fill(reconciliationPage.matchedOf, { matched: item.totals.lines_matched, total: item.totals.lines_total })}</dd></div>
                            <div><dt className="text-xs text-muted-foreground">{reconciliationPage.columnDifference}</dt><dd><Money amount={item.totals.difference} currency={account?.currency ?? "USD"} className={cn(item.totals.difference !== 0 && "text-chart-3")} /></dd></div>
                          </dl>
                          <Link href={`/financial-records/reconciliation/${rec.reconciliation_id}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 w-fit px-3")}>
                            {action(item)}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                  <ListFooter page={{ total: answer.total, page: answer.page, page_size: answer.page_size }} showing={reconciliationPage.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
                </>
              )}
            </TabsContent>
          </Tabs>
        )}
      </section>
    </>
  );
}

export function ReconciliationFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {reconciliationPage.heading}
      </h1>
      <ListSkeleton rows={6} />
    </div>
  );
}
