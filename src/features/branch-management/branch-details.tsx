"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChartNoAxesColumnIcon, CoinsIcon, EyeIcon, PencilIcon, PieChartIcon, ReceiptTextIcon, RotateCcwIcon, BanIcon } from "lucide-react";
import { ChangeIndicator } from "@/components/shared/change-indicator";
import { setSelectedBranch } from "@/lib/branch-selection";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { KpiCard, KpiRowSkeleton } from "@/components/shared/kpi-card";
import { NotFoundScreen } from "@/components/shared/not-found-screen";
import { Money } from "@/components/shared/money";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { NO_FIGURE } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { cn } from "@/lib/utils";
import { BranchAccounts } from "./branch-accounts";
import { BranchDialogs } from "./branch-dialogs";
import { BranchManagerCard } from "./branch-manager-card";
import { DailyChartSection } from "./charts/chart-sections";
import { answers, branchList, details, fill, labels } from "./content";
import { InviteManagerDialog, type InviteState } from "./invite-manager-dialog";
import { ReassignDialog } from "./reassign-dialog";
import { RecentActivity } from "./recent-activity";
import { findBranch } from "./rules";
import { useBranchActions } from "./use-branch-actions";
import { useReassign } from "./use-reassign";
import { useEffect, useState } from "react";
import { getBranchAction, getBranchKpisSummaryAction, listBranchManagersAction, type BranchKpiSummary } from "./actions";

/** "↗ 6.2% vs last month" under a figure; nothing when there was no last month to compare with */
function Change({ value, rise = "good" }: { value: number | null | undefined; rise?: "good" | "bad" }) {
  if (value === null || value === undefined) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <ChangeIndicator change={value} rise={rise} />
      {fill(details.changeVsLastMonth, { change: "" }).trim()}
    </p>
  );
}

export function BranchDetails({ branch_id }: { branch_id: string }) {
  const root = useFocusOnArrival();
  const router = useRouter();
  const { rows, update } = useBusinessRows();
  const actions = useBranchActions();
  const reassign = useReassign();
  const [inviting, setInviting] = useTransientDialog<InviteState>(null);
  const load = useScreenLoad({ ms: 0, failed: false });
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [summary, setSummary] = useState<BranchKpiSummary | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([
      getBranchAction(branch_id),
      listBranchManagersAction(),
      getBranchKpisSummaryAction(),
    ]).then(([branchRes, managersRes, summaryRes]) => {
      if (!active) return;
      // The branch and its manager are the page; the figures are extra (shown as "—" when unavailable)
      if (!branchRes.ok || !managersRes.ok) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setSummary(summaryRes.ok ? summaryRes.data : null);
      update((prev) => {
        let branches = prev.branches;
        {
          const exists = prev.branches.some((b) => b.branch_id === branchRes.data.branch_id);
          branches = exists
            ? prev.branches.map((b) => (b.branch_id === branchRes.data.branch_id ? branchRes.data : b))
            : [...prev.branches, branchRes.data];
        }

        const managers = managersRes.data.map((m) => {
            const isActive = m.status !== "DEACTIVATED";
            const requiresPasswordChange = m.status === "AWAITING_PASSWORD_CHANGE";
            const sentAt = m.invited_at ?? null;
            return {
              user: {
                user_id: m.user_id,
                user_name: m.user_name,
                email: m.email,
                role_name: "BRANCH_MANAGER" as const,
                branch_id: m.branch?.branch_id ?? null,
                business_id: prev.business.business_id,
                is_email_verified: null,
                requires_password_change: requiresPasswordChange,
                is_active: isActive,
                google_account_id: null,
                telegram_chat_id: null,
                profile_picture: null,
                language: "English" as const,
                deleted_at: null,
              },
              invitation: {
                status: (m.status === "INVITATION_EXPIRED" ? "EXPIRED" : "INVITED") as "EXPIRED" | "INVITED",
                sent_at: sentAt,
                expires_at: null,
                accepted_at: m.activated_at ?? null,
                branch_id: m.branch?.branch_id ?? null,
              },
              last_sent_ms: null,
              invited_this_session: false,
              api_status: m.status,
            };
          });

        return { ...prev, branches, managers };
      });
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [branch_id, update, attempt]);

  const branch = findBranch(rows.branches, branch_id);
  if (!branch) return <NotFoundScreen title={answers.branchNotFound} href="/branches" linkLabel={answers.backToBranches} />;

  const liveFigures = summary?.branchFigures[branch.branch_id];
  return (
    <div ref={root} className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Breadcrumb aria-label={labels.breadcrumb}>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link href="/branches" className="inline-flex h-10 items-center" />}>{details.breadcrumbRoot}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage>{branch.branch_name}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 wrap-anywhere">
            <div className="flex flex-wrap items-center gap-3">
              <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
                {branch.branch_name}
              </h1>
              <StatusBadge tone={branch.is_active ? "success" : "neutral"}>{branch.is_active ? branchList.active : branchList.deactivated}</StatusBadge>
            </div>
            <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-muted-foreground">
              {branch.address ? <span>{branch.address}</span> : null}
              {branch.contact_information ? <span>{branch.contact_information}</span> : null}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-10 px-3 text-primary"
              onClick={(event) => actions.request(branch.is_active ? "deactivate" : "reactivate", branch, event.currentTarget)}
            >
              {branch.is_active ? <BanIcon aria-hidden="true" /> : <RotateCcwIcon aria-hidden="true" />}
              {branch.is_active ? details.deactivate : details.reactivate}
            </Button>
            <Link href={`/branches/${branch.branch_id}/edit`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
              <PencilIcon aria-hidden="true" />
              {details.editBranch}
            </Link>
            {branch.is_active ? (
              <Button
                type="button"
                className="h-10 px-4"
                onClick={() => {
                  // The top bar's branch for every page that follows it (dashboard, banking, reports...)
                  setSelectedBranch(branch.branch_id);
                  router.push("/dashboard");
                }}
              >
                <EyeIcon aria-hidden="true" />
                {details.viewAs}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <ScreenLoad
        state={failed ? "error" : load.state}
        skeleton={<DetailsSkeleton />}
        errorText={answers.loadFailed}
        retryLabel={answers.tryAgain}
        onRetry={() => {
          load.retry();
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      >
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label={fill(details.revenue, { month: summary?.month ?? "—" })} value={<Money amount={liveFigures?.revenue} />} unit={liveFigures ? "USD" : undefined} keepFigure icon={<ChartNoAxesColumnIcon />}>
            <Change value={liveFigures?.revenue_change} />
          </KpiCard>
          <KpiCard label={fill(details.expenses, { month: summary?.month ?? "—" })} value={<Money amount={liveFigures?.expenses} />} unit={liveFigures ? "USD" : undefined} keepFigure icon={<ReceiptTextIcon />}>
            <Change value={liveFigures?.expenses_change} rise="bad" />
          </KpiCard>
          <KpiCard label={details.netProfit} value={<Money amount={liveFigures?.net_profit} />} unit={liveFigures ? "USD" : undefined} keepFigure icon={<CoinsIcon />}>
            <Change value={liveFigures?.net_profit_change} />
          </KpiCard>
          <KpiCard label={details.share} value={liveFigures?.share == null ? NO_FIGURE : `${liveFigures.share.toFixed(1)}%`} icon={<PieChartIcon />}>
            {liveFigures?.share_change == null ? null : (
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <ChangeIndicator change={liveFigures.share_change} unit="" />
                {fill(details.pointsVsLastMonth, { points: "" }).trim()}
              </p>
            )}
          </KpiCard>
        </div>

        {/* Two columns: the branch's figures (chart, activity) on the left; who and what runs it on the right */}
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <DailyChartSection branch_id={branch.branch_id} />
            <RecentActivity branch_id={branch.branch_id} />
          </div>
          <div className="grid min-w-0 gap-6 md:grid-cols-2 xl:grid-cols-1">
            <BranchManagerCard branch={branch} rows={rows} onReassign={reassign.request} onInvite={(opener) => setInviting({ opener, branch_id: branch.branch_id })} />
            <section className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <h2 className="text-base font-semibold">{details.detailsCard}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm wrap-anywhere">
                <dt className="text-muted-foreground">{details.address}</dt>
                <dd>{branch.address || NO_FIGURE}</dd>
                <dt className="text-muted-foreground">{details.phone}</dt>
                <dd>{branch.contact_information || NO_FIGURE}</dd>
              </dl>
            </section>
            <BranchAccounts branch_id={branch.branch_id} />
          </div>
        </div>
      </ScreenLoad>
      <BranchDialogs controller={actions} />
      <ReassignDialog controller={reassign} />
      <InviteManagerDialog state={inviting} onClose={() => setInviting(null)} />
    </div>
  );
}

function DetailsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <KpiRowSkeleton className="gap-6 sm:grid-cols-2 xl:grid-cols-4" />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-1">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
