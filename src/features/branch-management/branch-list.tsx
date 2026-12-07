"use client";

import { useState, useEffect } from "react";
import { ArrowDownIcon, ArrowUpIcon, SearchIcon, Building2Icon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { ScreenLoad } from "@/components/shared/screen-load";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { BranchKpis } from "./branch-kpis";
import { BranchCard, BranchTableRow } from "./branch-row";
import { BranchListSkeleton } from "./branch-skeleton";
import { CompareSection } from "./charts/chart-sections";
import { answers, branchList, fill, labels } from "./content";
import { PageHeader } from "./page-header";
import { BranchExport } from "./branch-export";
import { branchView, filterBranches, queryBranches, type BranchStatus } from "./queries";
import { BranchDialogs } from "./branch-dialogs";
import { useBranchActions } from "./use-branch-actions";
import { listBranchesAction, listBranchManagersAction, getBranchKpisSummaryAction, type BranchKpiSummary } from "./actions";

export function BranchList() {
  const root = useFocusOnArrival();
  const view = useView();
  const { rows, update } = useBusinessRows();
  const actions = useBranchActions();
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [liveKpis, setLiveKpis] = useState<BranchKpiSummary | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([listBranchesAction("all"), listBranchManagersAction(), getBranchKpisSummaryAction()]).then(([branchesRes, managersRes, kpisRes]) => {
      if (!active) return;
      // The branches and managers are the page; the money columns are extra (shown as "—" when unavailable)
      if (!branchesRes.ok || !managersRes.ok) throw new Error("Branch data could not be loaded.");
        update((prev) => ({ ...prev, branches: branchesRes.data, managers: managersRes.data.map((manager) => ({ user: { user_id: manager.user_id, user_name: manager.user_name, email: manager.email, role_name: "BRANCH_MANAGER" as const, branch_id: manager.branch?.branch_id ?? null, business_id: prev.business.business_id, is_email_verified: null, requires_password_change: manager.status === "AWAITING_PASSWORD_CHANGE", is_active: manager.status !== "DEACTIVATED", google_account_id: null, telegram_chat_id: null, profile_picture: null, language: "English" as const, deleted_at: null }, invitation: { status: manager.status === "INVITATION_EXPIRED" ? "EXPIRED" as const : "INVITED" as const, sent_at: manager.invited_at ?? null, expires_at: null, accepted_at: manager.activated_at ?? null, branch_id: manager.branch?.branch_id ?? null }, last_sent_ms: null, invited_this_session: false, api_status: manager.status })) }));
      setLiveKpis(kpisRes.ok ? kpisRes.data : null);
      setLoadState("ready");
    }).catch(() => {
      if (active) setLoadState("error");
    });
    return () => {
      active = false;
    };
  }, [update, attempt]);

  const current = branchView(view.params);
  const figuresOf = (branch_id: string) => liveKpis?.branchFigures?.[branch_id];
  const revenueOf = liveKpis?.branchFigures ? (branch_id: string) => figuresOf(branch_id)?.revenue : undefined;
  const page = queryBranches(rows.branches, current, revenueOf);
  // The search box keeps its own text, so typing never waits for the URL
  const [text, setText] = useState(current.q);

  const statusOptions: { value: BranchStatus; label: string }[] = [
    { value: "active", label: branchList.active },
    { value: "inactive", label: branchList.deactivated },
    { value: "all", label: branchList.all },
  ];
  const statusLabel = statusOptions.find((option) => option.value === current.status)?.label ?? branchList.active;

  const searching = current.q.trim() !== "";
  const heads = [branchList.columnBranch, branchList.columnManager, branchList.columnStatus];
  const money = [branchList.columnRevenue, branchList.columnExpenses, branchList.columnNetProfit];

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader page="branches" />
      <ScreenLoad
        state={loadState}
        skeleton={<BranchListSkeleton />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          setLoadState("loading");
          setAttempt((value) => value + 1);
        }}
      >
        <BranchKpis rows={rows} liveSummary={liveKpis} />

        <CompareSection />

        <section className="rounded-xl border bg-card">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                aria-label={branchList.search}
                placeholder={branchList.search}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  view.setSearch(event.target.value);
                }}
                className="h-10 pl-9 text-sm md:text-sm"
              />
            </div>
            <FilterMenu
              triggerLabel={fill(branchList.status, { status: statusLabel })}
              value={current.status}
              options={statusOptions}
              onChange={(status) => view.set({ status: status === "active" ? null : status })}
            />
            <div className="sm:ml-auto">
              <BranchExport branches={filterBranches(rows.branches, current, revenueOf)} managers={rows.managers} figuresOf={figuresOf} />
            </div>
          </div>

          {page.total === 0 ? (
            <EmptyState
              icon={<Building2Icon />}
              title={searching ? fill(branchList.noMatch.title, { search: current.q.trim() }) : branchList.noDeactivated}
              text={searching ? branchList.noMatch.text : undefined}
            />
          ) : (
            <>
              <div className="hidden md:block">
                <Table className="min-w-[56rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
                  <TableHeader>
                    <TableRow>
                      {heads.map((head) => (
                        <TableHead key={head} scope="col">
                          {head}
                        </TableHead>
                      ))}
                      {money.map((head) =>
                        head === branchList.columnRevenue ? (
                          <TableHead key={head} scope="col" className="text-right" aria-sort={current.sort === "revenue-asc" ? "ascending" : "descending"}>
                            <button
                              type="button"
                              title={current.sort === "revenue-asc" ? branchList.sortLowest : branchList.sortHighest}
                              onClick={() => view.set({ sort: current.sort === "revenue-asc" ? null : "revenue-asc" })}
                              className="-mx-1 inline-flex h-8 items-center gap-1 rounded-md px-1 whitespace-nowrap hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                            >
                              {current.sort === "revenue-asc" ? <ArrowUpIcon aria-hidden="true" className="size-3.5" /> : <ArrowDownIcon aria-hidden="true" className="size-3.5" />}
                              {head}
                            </button>
                          </TableHead>
                        ) : (
                          <TableHead key={head} scope="col" className="text-right whitespace-nowrap">
                            {head}
                          </TableHead>
                        ),
                      )}
                      <TableHead className="w-12" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {page.rows.map((branch) => (
                      <BranchTableRow
                        key={branch.branch_id}
                        branch={branch}
                        managers={rows.managers}
                        onAction={actions.request}
                        overrideFigures={liveKpis?.branchFigures?.[branch.branch_id]}
                      />
                    ))}
                  </TableBody>
                </Table>
              </div>
              <ul className="divide-y md:hidden">
                {page.rows.map((branch) => (
                  <BranchCard
                    key={branch.branch_id}
                    branch={branch}
                    managers={rows.managers}
                    onAction={actions.request}
                    overrideFigures={liveKpis?.branchFigures?.[branch.branch_id]}
                  />
                ))}
              </ul>
              <ListFooter
                page={page}
                showing={branchList.showing}
                labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }}
                onPageChange={view.setPage}
              />
            </>
          )}
        </section>
      </ScreenLoad>
      <BranchDialogs controller={actions} />
    </div>
  );
}
