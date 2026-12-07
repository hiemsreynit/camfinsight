"use client";

import { BuildingIcon, ChevronRightIcon } from "lucide-react";
import { FilterMenu } from "@/components/shared/filter-menu";
import { useViewer } from "@/components/layout/use-viewer";
import { orderBranches } from "@/lib/branch-helpers";
import { formatMoney } from "@/lib/money";
import { useView } from "@/lib/use-view";
import { AccountRows } from "./accounts-table";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { useBankingRows } from "./banking-rows-provider";
import { accountsPage, bankingTabs, common, fill } from "./content";
import { getFinancialAccounts, type AccountDto } from "./banking-service";
import { convert, sumAmounts } from "./rules";
import { useBankingRead } from "./use-banking-api";

function totalOf(accounts: AccountDto[], rate: number | null): number | null {
  const parts: number[] = [];
  for (const account of accounts) {
    for (const balance of account.balances) {
      const usd = convert(balance.current_balance, balance.currency, "USD", rate);
      if (usd === null) return null;
      parts.push(usd);
    }
  }
  return sumAmounts(parts);
}

export function BranchList({ includeInactive }: { includeInactive: boolean }) {
  const view = useView();
  const viewer = useViewer(null);
  const { setBranch } = useBankingRows();
  const read = useBankingRead((env) => getFinancialAccounts(env, { include_inactive: includeInactive }));
  return (
    <section aria-labelledby="branches-title" className="flex flex-col gap-4" data-slot="branch-list">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="branches-title" className="text-lg font-semibold">
            {bankingTabs.branchesTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{bankingTabs.branchesSubtitle}</p>
        </div>
        <FilterMenu
          triggerLabel={includeInactive ? accountsPage.statusAll : accountsPage.statusActive}
          value={includeInactive ? "all" : "active"}
          defaultValue="active"
          options={[
            { value: "active", label: accountsPage.statusOptionActive },
            { value: "all", label: accountsPage.statusOptionAll },
          ]}
          onChange={(next) => view.set({ status: next === "all" ? "all" : null })}
        />
      </div>
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={3} />}>
        {(data) => {
          const rate = read.env?.rate ?? null;
          const shared = data.rows.filter((a) => a.branch_id === null);
          const own = data.rows.filter((a) => a.branch_id !== null);
          const branches = orderBranches(viewer.branches.filter((b) => b.is_active || data.rows.some((a) => a.branch_id === b.branch_id)));
          return (
            <>
              {/* One card per branch: its name, how many accounts, and their total; opening it shows its accounts */}
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-slot="branch-rows">
                {branches.map((b) => {
                  const accounts = data.rows.filter((a) => a.branch_id === b.branch_id);
                  const total = totalOf(accounts, rate);
                  return (
                    <li key={b.branch_id} data-row={b.branch_id}>
                      <button
                        type="button"
                        data-slot="branch-card"
                        aria-label={fill(bankingTabs.openBranch, { branch_name: b.branch_name })}
                        onClick={() => setBranch(b.branch_id)}
                        className="flex h-full w-full items-center gap-3 rounded-xl border bg-card p-4 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none"
                      >
                        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-5">
                          <BuildingIcon />
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-medium">{b.branch_name}</span>
                            {b.is_active ? null : <span className="shrink-0 rounded-full bg-muted px-2 text-xs font-normal text-muted-foreground">{common.branchInactive}</span>}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {accounts.length === 0 ? bankingTabs.branchNoAccounts : fill(accounts.length === 1 ? bankingTabs.branchAccountsOne : bankingTabs.branchAccounts, { count: accounts.length })}
                          </span>
                        </span>
                        <span className="shrink-0 font-numeric font-semibold tabular-nums">{total === null ? "—" : formatMoney(total, "USD")}</span>
                        <ChevronRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shared.length > 0 ? (
                <div className="flex flex-col gap-3" data-slot="shared-accounts">
                  <SectionTitle title={bankingTabs.sharedTitle} count={shared.length} />
                  <div className="overflow-hidden rounded-xl border bg-card">
                    <AccountRows accounts={shared} owner rate={rate} menu showBranch={false} />
                  </div>
                </div>
              ) : null}
              {own.length > 0 ? (
                <div className="flex flex-col gap-3" data-slot="branch-accounts">
                  <SectionTitle title={bankingTabs.ownTitle} count={own.length} />
                  <div className="overflow-hidden rounded-xl border bg-card">
                    <AccountRows accounts={own} owner rate={rate} menu />
                  </div>
                </div>
              ) : null}
            </>
          );
        }}
      </BankingLoad>
    </section>
  );
}

/** A group's name with how many accounts it holds */
function SectionTitle({ title, count }: { title: string; count: number }) {
  return (
    <h3 className="flex items-center gap-2 font-semibold">
      {title}
      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 font-numeric text-xs font-medium tabular-nums text-muted-foreground">{count}</span>
    </h3>
  );
}
