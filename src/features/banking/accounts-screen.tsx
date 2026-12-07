"use client";

import { PlusIcon, SearchXIcon, UploadIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { Button } from "@/components/ui/button";
import { useViewer } from "@/components/layout/use-viewer";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { AccountCard } from "./account-card";
import { AddAccountButton } from "./account-actions";
import { AccountRows } from "./accounts-table";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { PageHeader, LinkButton } from "./banking-ui";
import { useBankingRows } from "./banking-rows-provider";
import { accountsPage, accountTypes, common, fill, m, overview } from "./content";
import { getFinancialAccounts, type AccountList } from "./banking-service";
import { accountsView } from "./queries";
import { SearchBox } from "./search-box";
import { useBankingEnv, useBankingRead } from "./use-banking-api";

export function AccountsScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const arrival = useFocusOnArrival();
  const root = embedded ? undefined : arrival;
  const view = useView();
  const current = accountsView(view.params);
  const viewer = useViewer(null);
  const { branch } = useBankingRows();
  const { owner } = useBankingEnv();
  const branchFilter = owner && branch === null ? current.branch : null;
  const read = useBankingRead((env) =>
    getFinancialAccounts(env, {
      search: current.q,
      account_type: current.type ?? undefined,
      include_inactive: current.status === "all",
      branch_id: branchFilter && branchFilter !== "business_wide" ? branchFilter : branch,
      business_wide: branchFilter === "business_wide",
    }),
  );
  const filtered = current.q !== "" || current.type !== null || branchFilter !== null;
  const scopeName = branch === null ? null : (viewer.branches.find((b) => b.branch_id === branch)?.branch_name ?? null);
  const typeOptions = [{ value: "", label: accountsPage.typeAll }, ...(["BANK_ACCOUNT", "CASH_TILL"] as const).map((value) => ({ value, label: accountTypes[value] }))];
  const branchOptions = [
    { value: "", label: accountsPage.branchAll },
    ...viewer.branches.map((b) => ({ value: b.branch_id, label: b.branch_name })),
    { value: "business_wide", label: common.businessWide },
  ];
  const branchLabel = branchOptions.find((o) => o.value === (branchFilter ?? ""))?.label ?? accountsPage.branchAll;
  return (
    <div ref={root} className="flex flex-col gap-6">
      {embedded ? null : (
        <PageHeader title={accountsPage.title} subtitle={!viewer.ready ? undefined : owner ? accountsPage.subtitle : fill(overview.subtitleManager, { branch_name: viewer.ownBranch?.branch_name ?? "", rule: m.M11 })}>
          <LinkButton href="/banking/import">
            <UploadIcon aria-hidden="true" />
            {overview.importStatement}
          </LinkButton>
          <AddAccountButton />
        </PageHeader>
      )}
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchBox label={accountsPage.searchLabel} q={current.q} onSearch={view.setSearch} />
        <div className="flex flex-wrap items-center gap-2">
          <FilterMenu triggerLabel={fill(common.filterTrigger, { label: accountsPage.typeFilter, value: current.type ? accountTypes[current.type as keyof typeof accountTypes] : accountsPage.typeAll })} value={current.type ?? ""} options={typeOptions} onChange={(next) => view.set({ type: next === "" ? null : next })} />
          {owner && branch === null ? <FilterMenu triggerLabel={fill(common.filterTrigger, { label: accountsPage.branchFilter, value: branchLabel })} value={branchFilter ?? ""} options={branchOptions} onChange={(next) => view.set({ branch: next === "" ? null : next })} /> : null}
          <FilterMenu
            triggerLabel={current.status === "all" ? accountsPage.statusAll : accountsPage.statusActive}
            value={current.status}
            defaultValue="active"
            options={[
              { value: "active", label: accountsPage.statusOptionActive },
              { value: "all", label: accountsPage.statusOptionAll },
            ]}
            onChange={(next) => view.set({ status: next === "all" ? "all" : null })}
          />
          {read.result?.body.data ? <p className="text-sm text-muted-foreground">{fill(accountsPage.count, { active: read.result.body.data.active_count, deactivated: read.result.body.data.deactivated_count })}</p> : null}
        </div>
        <div role="group" aria-label={accountsPage.view} className="flex items-center rounded-lg bg-muted p-0.5 lg:ml-auto">
          {(["cards", "list"] as const).map((value) => (
            <Button key={value} type="button" variant="ghost" aria-pressed={current.view === value} onClick={() => view.set({ view: value === "cards" ? null : value })} className={cn("h-10 px-3", current.view === value && "bg-card shadow-xs")}>
              {value === "cards" ? accountsPage.cards : accountsPage.list}
            </Button>
          ))}
        </div>
      </div>
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => <AccountsBody data={data} rate={read.env?.rate ?? null} owner={owner} view={current.view} filtered={filtered} showingAll={current.status === "all"} branchText={owner ? scopeName : (viewer.ownBranch?.branch_name ?? "")} onClear={() => view.set({ q: null, type: null, status: null, branch: null })} onShowDeactivated={() => view.set({ status: "all" })} />}
      </BankingLoad>
    </div>
  );
}

function AccountsBody({
  data,
  rate,
  owner,
  view,
  filtered,
  showingAll,
  branchText,
  onClear,
  onShowDeactivated,
}: {
  data: AccountList;
  rate: number | null;
  owner: boolean;
  view: "cards" | "list";
  filtered: boolean;
  showingAll: boolean;
  /** The branch whose text an empty list shows: a manager's own, or the owner's switched one; null under All branches */
  branchText: string | null;
  onClear: () => void;
  onShowDeactivated: () => void;
}) {
  if (data.rows.length === 0) {
    if (!filtered && !showingAll && data.active_count === 0 && data.deactivated_count > 0) {
      return (
        <EmptyState icon={<PlusIcon />} title={m.M80} className="rounded-xl border bg-card">
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onShowDeactivated}>
            {m.M80Button}
          </Button>
          {owner ? <AddAccountButton /> : null}
        </EmptyState>
      );
    }
    if (filtered) {
      return (
        <EmptyState icon={<SearchXIcon />} title={m.M73Accounts} className="rounded-xl border bg-card">
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClear}>
            {accountsPage.clearFilters}
          </Button>
        </EmptyState>
      );
    }
    return branchText === null ? (
      <EmptyState icon={<PlusIcon />} title={m.M30NoAccountsTitle} text={m.M30NoAccounts} className="rounded-xl border bg-card">
        <AddAccountButton />
      </EmptyState>
    ) : (
      <EmptyState icon={<PlusIcon />} title={fill(m.M30NoAccountsManager, { branch_name: branchText })} className="rounded-xl border bg-card" />
    );
  }
  if (view === "list") {
    return (
      <div className="rounded-xl border bg-card">
        <AccountRows accounts={data.rows} owner={owner} rate={rate} menu />
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {data.rows.map((account) => (
        <AccountCard key={account.financial_account_id} account={account} owner={owner} rate={rate} />
      ))}
    </div>
  );
}

export function AccountsFallback() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={accountsPage.title} />
      <BankingSkeleton cards={0} rows={6} />
    </div>
  );
}
