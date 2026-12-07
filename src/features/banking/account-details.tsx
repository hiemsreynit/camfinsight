"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { UploadIcon } from "lucide-react";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useViewer } from "@/components/layout/use-viewer";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-actions";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { useBankingRows, useFollowScope } from "./banking-rows-provider";
import { CategoriesTab } from "./categories-tab";
import { common, details, fill, m, providers } from "./content";
import { ImportsList } from "./imports-screen";
import { getFinancialAccount } from "./banking-service";
import type { AccountDto } from "./banking-env";
import { date, OverviewTab } from "./overview-tab";
import { tabOf, type AccountTab } from "./queries";
import { TillOverview } from "./till-overview";
import { TransactionsTab } from "./transactions-tab";
import { useBankingEnv, useBankingRead } from "./use-banking-api";

export function AccountDetails({ id }: { id: string }) {
  const root = useFocusOnArrival();
  const read = useBankingRead((env) => getFinancialAccount(env, id));
  const { branch } = useBankingRows();
  const router = useRouter();
  const account = read.result?.body.data?.account ?? null;

  const { settled } = useFollowScope(account ? { id: account.financial_account_id, branch_id: account.branch_id } : null);
  const arrival = useRef<{ id: string; branch: string | null } | null>(null);
  const accountId = account?.financial_account_id ?? null;
  const accountBranch = account?.branch_id ?? null;
  useEffect(() => {
    if (accountId === null || !settled) return;
    if (arrival.current?.id !== accountId) {
      arrival.current = { id: accountId, branch };
      return;
    }
    if (branch !== arrival.current.branch && branch !== null && accountBranch !== branch) router.replace("/banking");
  }, [accountId, accountBranch, settled, branch, router]);

  return (
    <div ref={root} className="flex flex-col gap-6">
      <BankingLoad
        read={read}
        skeleton={
          <div className="flex flex-col gap-6">
            <h1 tabIndex={-1} className="sr-only">
              {details.accounts}
            </h1>
            <BankingSkeleton />
          </div>
        }
        notFound={<NotFoundScreen title={read.result?.body.message ?? m.M29Manager} href="/banking" linkLabel={details.notFoundLink} />}
      >
        {(data) => <Frame detail={data.account} />}
      </BankingLoad>
    </div>
  );
}

function Frame({ detail: account }: { detail: AccountDto }) {
  const viewer = useViewer(null);
  const view = useView();
  const pathname = usePathname();
  const till = account.account_type === "CASH_TILL";
  // Owner-only parts (the Categories tab, the "…" menu) are decided with `canAccess` (`banking_owner`), never from the branch scope
  const { owner } = useBankingEnv();
  const requested = tabOf(view.params.get("tab"));
  const allowed: AccountTab[] = till ? ["overview", "transactions"] : owner ? ["overview", "transactions", "categories", "statements"] : ["overview", "transactions", "statements"];
  const tab = allowed.includes(requested) ? requested : "overview";
  useEffect(() => {
    if (viewer.ready && requested !== tab) view.set({ tab: null });
  }, [viewer.ready, requested, tab, view]);

  const labels: Record<AccountTab, string> = { overview: details.tabOverview, transactions: details.tabTransactions, categories: details.tabCategories, statements: details.tabStatements };
  const subtitle = till
    ? fill(details.subtitleTill, { used_by: account.branch_name ?? common.businessWide, date: date(account.opening_balance_date) })
    : [
        account.provider ? providers[account.provider] : null,
        account.account_number_last4 ? fill(details.subtitleEnding, { last4: account.account_number_last4 }) : null,
        account.branch_name ?? common.businessWide,
        fill(details.subtitleOpened, { date: date(account.opening_balance_date) }),
      ]
        .filter(Boolean)
        .join(" · ");
  return (
    <>
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={details.breadcrumbs}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/banking" className="inline-flex min-h-10 items-center" />}>{details.banking}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/banking" className="inline-flex min-h-10 items-center" />}>{details.accounts}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="max-w-48 truncate sm:max-w-none">{account.account_name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 tabIndex={-1} className="min-w-0 text-2xl font-semibold wrap-anywhere outline-none">
                {account.account_name}
              </h1>
              <StatusBadge tone={account.is_active ? "success" : "neutral"}>{account.is_active ? details.active : details.deactivated}</StatusBadge>
              {account.currency ? <span className="inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium">{account.currency}</span> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {till ? null : (
              <>
                {account.is_active ? (
                  <Link href={`/banking/import?account=${account.financial_account_id}&from=${encodeURIComponent(pathname)}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
                    <UploadIcon aria-hidden="true" />
                    {details.importStatement}
                  </Link>
                ) : (
                  <>
                    <Button type="button" variant="outline" aria-disabled="true" tabIndex={-1} aria-describedby="import-hint" className="h-10 cursor-default px-4 opacity-50">
                      <UploadIcon aria-hidden="true" />
                      {details.importStatement}
                    </Button>
                    <span id="import-hint" className="text-sm text-muted-foreground">
                      {owner ? m.M81 : m.M83}
                    </span>
                  </>
                )}
              </>
            )}
            <AccountMenu account={account} className="border" />
          </div>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(next) => view.set({ tab: next === "overview" ? null : String(next), q: null, date: null, type: null, category: null, recon: null, size: null, status: null, account: null, period: null })}>
        <TabsList variant="line" aria-label={details.tabs} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b">
          {allowed.map((value) => (
            <TabsTrigger key={value} value={value} className="h-10! flex-none px-3 data-active:text-primary">
              {labels[value]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="pt-4">
          {till ? <TillOverview account={account} /> : <OverviewTab account={account} />}
        </TabsContent>
        <TabsContent value="transactions" className="pt-4">
          <TransactionsTab account={account} />
        </TabsContent>
        {owner && !till ? (
          <TabsContent value="categories" className="pt-4">
            <CategoriesTab account={account} />
          </TabsContent>
        ) : null}
        {!till ? (
          <TabsContent value="statements" className="pt-4">
            <ImportsList accountId={account.financial_account_id} />
          </TabsContent>
        ) : null}
      </Tabs>
    </>
  );
}
