"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ArrowLeftIcon, PlusIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { WarningNotice } from "@/components/shared/warning-notice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewer } from "@/components/layout/use-viewer";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { AddAccountButton } from "./account-actions";
import { AccountsScreen } from "./accounts-screen";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { BranchBanner } from "./branch-banner";
import { BranchList } from "./branch-list";
import { useBankingRows } from "./banking-rows-provider";
import { bankingTabs, fill, m, overview } from "./content";
import { getOverview, type OverviewData } from "./banking-service";
import { NeedsAttention } from "./needs-attention";
import { TotalCards } from "./total-cards";
import { useBankingEnv, useBankingRead } from "./use-banking-api";

const CashPositionChart = dynamic(() => import("./cash-position-chart"), { ssr: false, loading: () => <Skeleton className="h-64" /> });

export function AccountsTab() {
  const { branch, setBranch } = useBankingRows();
  const { owner, ready } = useBankingEnv();
  if (!ready) return <BankingSkeleton />;
  if (!owner) return <ManagerAccounts />;
  if (branch !== null) return <BranchAccounts onBack={() => setBranch(null)} />;
  return <AllBranches />;
}

function AllBranches() {
  const view = useView();
  const { display } = useBankingRows();
  const [range, setRange] = useState<7 | 31 | 90>(31);
  const read = useBankingRead((env) => getOverview(env, { branch_id: null, display_currency: display, range_days: range }));
  return (
    <BankingLoad read={read} skeleton={<BankingSkeleton />}>
      {(data) => (
        <div className="flex flex-col gap-6">
          <OwnerOverview data={data} display={display} range={range} setRange={setRange} includeInactive={view.params.get("status") === "all"} />
        </div>
      )}
    </BankingLoad>
  );
}

/** One branch the owner opened: a way back to all branches, then that branch's accounts with their search and filters */
function BranchAccounts({ onBack }: { onBack: () => void }) {
  const viewer = useViewer(null);
  const { branch } = useBankingRows();
  const name = viewer.branches.find((b) => b.branch_id === branch)?.branch_name ?? "";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="h-10 gap-2 px-3" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" />
          {bankingTabs.backToBranches}
        </Button>
        <h2 className="text-lg font-semibold">{name}</h2>
      </div>
      <AccountsScreen embedded />
      <NeedsAttention />
    </div>
  );
}

function ManagerAccounts() {
  const viewer = useViewer(null);
  const branchName = viewer.ownBranch?.branch_name ?? "";
  const read = useBankingRead((env) => getOverview(env, { branch_id: null, display_currency: "USD", range_days: 31 }));
  return (
    <div className="flex flex-col gap-6">
      <BranchBanner branch_name={branchName} />
      {read.state === "ready" && read.result?.body.data?.exchange_rate === null ? <WarningNotice>{m.M77}</WarningNotice> : null}
      <AccountsScreen embedded />
      <NeedsAttention />
    </div>
  );
}

function AllDeactivated({ owner }: { owner: boolean }) {
  const view = useView();
  return (
    <EmptyState icon={<PlusIcon />} title={m.M80} className="rounded-xl border bg-card">
      <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set({ status: "all" })}>
        {m.M80Button}
      </Button>
      {owner ? <AddAccountButton /> : null}
    </EmptyState>
  );
}

function OwnerOverview({ data, display, range, setRange, includeInactive }: { data: OverviewData; display: "USD" | "KHR"; range: 7 | 31 | 90; setRange: (range: 7 | 31 | 90) => void; includeInactive: boolean }) {
  if (data.active_accounts === 0 && !includeInactive) {
    if (data.deactivated_accounts > 0) {
      return (
        <>
          <AllDeactivated owner />
          <NeedsAttention />
        </>
      );
    }
    return (
      <EmptyState icon={<PlusIcon />} title={m.M30NoAccountsTitle} text={m.M30NoAccounts} className="rounded-xl border bg-card">
        <AddAccountButton />
      </EmptyState>
    );
  }
  const ranges = [
    [7, overview.range7],
    [31, overview.range31],
    [90, overview.range90],
  ] as const;
  return (
    <>
      {data.exchange_rate === null ? <WarningNotice>{m.M51}</WarningNotice> : null}
      <TotalCards data={data} display={display} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section aria-labelledby="cash-title" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 xl:col-span-2" data-slot="cash-position">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="cash-title" className="text-lg font-semibold">
                {overview.chartTitle}
              </h2>
              <p className="text-sm text-muted-foreground">{fill(overview.chartSubtitle, { currency: display, days: range })}</p>
            </div>
            <div role="group" aria-label={overview.range} className="flex items-center rounded-lg bg-muted p-0.5">
              {ranges.map(([value, label]) => (
                <Button key={value} type="button" variant="ghost" aria-pressed={range === value} onClick={() => setRange(value)} className={cn("h-10 px-3", range === value && "bg-card shadow-xs")}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {!data.series || data.series.length === 0 ? (
            <p data-slot="chart-no-rate" className="flex min-h-64 flex-1 items-center justify-center rounded-lg bg-muted/40 px-4 text-center text-sm text-muted-foreground">
              {m.M51}
            </p>
          ) : (
            <div className="flex min-h-64 flex-1 flex-col">
              <CashPositionChart points={data.series.map((p) => ({ date: p.date, amount: p.amount ?? 0 }))} currency={display} />
            </div>
          )}
        </section>
        <NeedsAttention />
      </div>
      <BranchList includeInactive={includeInactive} />
    </>
  );
}
