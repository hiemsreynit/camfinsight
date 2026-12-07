"use client";

import { useViewer } from "@/components/layout/use-viewer";
import { useNavCounts } from "@/components/layout/nav-counts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { AddAccountButton } from "./account-actions";
import { PageHeader } from "./banking-ui";
import { BankingSkeleton } from "./banking-skeleton";
import { useBankingRows } from "./banking-rows-provider";
import { bankingTabs, fill, m, overview } from "./content";
import { ImportsScreen } from "./imports-screen";
import { AccountsTab } from "./overview-screen";
import { UncategorisedScreen } from "./uncategorised-screen";
import { useBankingEnv } from "./use-banking-api";

const TABS = ["accounts", "uncategorised", "imports"] as const;
type Tab = (typeof TABS)[number];
// What a tab owns in the URL; switching tabs drops it so one tab's filters never leak into the next
const TAB_PARAMS = ["q", "status", "type", "branch", "view", "account", "period", "page", "sort", "order"];

export function BankingScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const viewer = useViewer(null);
  const counts = useNavCounts();
  const { branch } = useBankingRows();
  const { owner, ready } = useBankingEnv();
  const param = view.params.get("tab");
  const tab: Tab = (TABS as readonly string[]).includes(param ?? "") ? (param as Tab) : "accounts";
  const scopeName = branch === null ? null : (viewer.branches.find((b) => b.branch_id === branch)?.branch_name ?? null);
  const branchName = viewer.ownBranch?.branch_name ?? "";
  const labels: Record<Tab, string> = { accounts: bankingTabs.accounts, uncategorised: bankingTabs.uncategorised, imports: bankingTabs.imports };
  const count: Record<Tab, number | null> = { accounts: counts.bank_accounts, uncategorised: counts.uncategorised, imports: null };
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        title={overview.title}
        subtitle={!ready ? undefined : owner ? (scopeName ? fill(overview.subtitleBranch, { branch_name: scopeName }) : overview.subtitle) : fill(overview.subtitleManager, { branch_name: branchName, rule: m.M11 })}
      >
        <AddAccountButton />
      </PageHeader>
      <Tabs value={tab} onValueChange={(next) => view.set({ tab: next === "accounts" ? null : String(next), ...Object.fromEntries(TAB_PARAMS.map((key) => [key, null])) })}>
        <TabsList variant="line" aria-label={bankingTabs.label} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b p-0!">
          {TABS.map((value) => (
            <TabsTrigger key={value} value={value} className="h-10! flex-none gap-2 px-3 first:pl-0 data-active:text-primary">
              {labels[value]}
              {count[value] !== null && count[value] > 0 ? <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{count[value]}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="accounts" className="pt-4">
          <AccountsTab />
        </TabsContent>
        <TabsContent value="uncategorised" className="pt-4">
          <UncategorisedScreen embedded />
        </TabsContent>
        <TabsContent value="imports" className="pt-4">
          <ImportsScreen embedded />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function BankingFallback() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={overview.title} />
      <BankingSkeleton />
    </div>
  );
}
