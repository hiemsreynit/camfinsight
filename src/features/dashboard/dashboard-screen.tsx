"use client";

import { useView } from "@/lib/use-view";
import { useCallback, useEffect, useState } from "react";
import { AlertCircleIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useCurrentUser } from "@/components/layout/use-current-user";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { branchScope } from "@/lib/permissions";
import { useSelection } from "@/lib/branch-selection";
import { useSessionUser } from "@/lib/session/session-user";
import type { User } from "@/lib/types/authentication";
import { useArrivalFocus } from "@/lib/use-focus";
import { loadDashboardBundleAction, type LiveDashboardBundle } from "./actions";
import { Board } from "./board";
import { fill, header } from "./content";
import { DashboardHeader, MonthPicker, monthParam } from "./dashboard-header";
import { DashboardSkeleton } from "./dashboard-skeleton";
import { DashboardToolbar } from "./dashboard-toolbar";
import { greetingAt, liveDashboardFigures } from "./figures";
import { figuresScope, type DashboardScope } from "./scope";

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function currentMonthLabel(): string {
  const now = new Date();
  return `${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
}

function formatYearMonth(ym: string | undefined | null): string {
  if (!ym) return currentMonthLabel();
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!year || monthIdx < 0 || monthIdx > 11) return currentMonthLabel();
  return `${MONTH_NAMES[monthIdx]} ${year}`;
}

export function DashboardScreen() {
  const { root, focusNext } = useArrivalFocus();
  const session = useSessionUser();
  const { update } = useBusinessRows();
  const user = useCurrentUser() as (User & { user_id: string }) | null;
  const selection = useSelection();
  // The KPI cards' month (`?month=YYYY-MM`); null = this month
  const month = monthParam(useView().params.get("month"));

  const [liveBundle, setLiveBundle] = useState<LiveDashboardBundle | null>(null);
  const [liveStatus, setLiveStatus] = useState<"loading" | "ready" | "error">("loading");
  const [liveError, setLiveError] = useState<string>("");
  const [attempt, setAttempt] = useState(0);

  const liveBranches = liveBundle?.branches ?? [];
  const wantedScope = branchScope(user, selection.branch_id);
  const sanitizedSelectionBranchId = wantedScope.branch_id;
  const activeBranchId = wantedScope.locked
    ? (wantedScope.branch_id ?? null)
    : liveBundle
      ? (liveBranches.find((b) => b.branch_id === sanitizedSelectionBranchId && b.is_active)?.branch_id ?? null)
      : sanitizedSelectionBranchId;

  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadDashboardBundleAction({ branchId: activeBranchId, month }).then((res) => {
      if (!active) return;
      if (res.ok) {
        setLiveBundle(res.data);
        setLiveStatus("ready");
        update((prev) => ({
          ...prev,
          branches: res.data.branches,
          business: res.data.business
            ? {
                ...prev.business,
                business_id: res.data.business.business_id,
                business_name: res.data.business.business_name,
                email: res.data.business.email,
                phone_number: res.data.business.phone_number,
                address: res.data.business.address,
                country: res.data.business.country,
                logo: res.data.business.logo_url ?? res.data.business.logo,
                exchange_rate: res.data.business.exchange_rate,
                created_at: res.data.business.created_at,
                updated_at: res.data.business.updated_at,
              }
            : session?.business_name
              ? { ...prev.business, business_name: session.business_name }
              : prev.business,
        }));
      } else {
        setLiveError(res.message);
        setLiveStatus("error");
      }
    });
    return () => {
      active = false;
    };
  }, [user, activeBranchId, month, attempt, update, session?.business_name]);

  const retryLive = useCallback(() => {
    setLiveStatus("loading");
    setAttempt((c) => c + 1);
  }, []);

  const ready = user !== null && liveStatus === "ready" && liveBundle !== null;

  useEffect(() => {
    if (ready && document.activeElement === document.body) focusNext("h1");
  }, [ready, focusNext]);

  const locked = user !== null && branchScope(user, null).locked;
  const fallbackMonth = month ? formatYearMonth(month) : currentMonthLabel();

  let page: React.ReactNode;
  if (user === null || liveStatus === "loading") {
    page = (
      <>
        <DashboardHeader title={header.title} subtitle={fill(header.loading, { month: fallbackMonth })}>
          <MonthPicker />
        </DashboardHeader>
        <DashboardSkeleton />
      </>
    );
  } else if (liveStatus === "error" || !liveBundle) {
    page = (
      <>
        <DashboardHeader title={header.title} subtitle="">
          <MonthPicker />
        </DashboardHeader>
        <EmptyState
          icon={<AlertCircleIcon />}
          title="Couldn't load dashboard"
          text={liveError || "We couldn't load your dashboard right now. Please try again."}
        >
          <Button type="button" variant="outline" className="h-10 px-4" onClick={retryLive}>
            Try again
          </Button>
        </EmptyState>
      </>
    );
  } else {
    const resolvedBranchId = wantedScope.locked
      ? (wantedScope.branch_id ?? null)
      : (liveBranches.find((b) => b.branch_id === wantedScope.branch_id && b.is_active)?.branch_id ?? null);
    const resolvedBranchName =
      resolvedBranchId === null
        ? ""
        : (liveBranches.find((b) => b.branch_id === resolvedBranchId)?.branch_name ?? "");
    const scope: DashboardScope = {
      locked: wantedScope.locked,
      branch_id: resolvedBranchId,
      branch_name: resolvedBranchName,
    };

    const rate = liveBundle.business.exchange_rate;
    const branchName = scope.branch_id === null ? null : scope.branch_name;

    const figures = liveDashboardFigures({
      scope: figuresScope(scope),
      currency: selection.currency,
      rate,
      kpis: liveBundle.kpis,
      previousKpis: liveBundle.previousKpis,
      incomeSpending: liveBundle.incomeSpending,
      healthScore: liveBundle.healthScore,
      expensesByCategory: liveBundle.expensesByCategory,
      incomeByCategory: liveBundle.incomeByCategory,
      alerts: liveBundle.alerts,
      payablesReceivables: liveBundle.payablesReceivables,
      recentTransactions: liveBundle.recentTransactions,
    });
    const allTime = liveBundle.kpis.all_time === true;
    const monthLabel = formatYearMonth(liveBundle.kpis.month);
    const scopeText = branchName === null ? header.scopeAll : fill(header.scopeBranch, { branch: branchName });
    const greeting = { morning: header.morning, afternoon: header.afternoon, evening: header.evening }[
      greetingAt(new Date())
    ];
    page = (
      <Board
        key={user.user_id}
        user_id={user.user_id}
        savedLayout={liveBundle.layout}
        title={header.title}
        subtitle={fill(allTime ? header.summaryAllTime : header.summary, {
          greeting,
          first_name: firstName(user.user_name),
          scope: scopeText,
          month: monthLabel,
        })}
        figures={figures}
        rate={rate}
        branchName={branchName}
        allBranches={branchName === null}
        onFocusHeading={() => focusNext("h1")}
        resolvedMonth={liveBundle.kpis.all_time ? "all" : liveBundle.kpis.month}
      />
    );
  }

  return (
    <div ref={root} data-slot="dashboard-screen" className="flex flex-col gap-6">
      {user === null ? null : <DashboardToolbar branches={liveBranches} showBranch={!locked} />}
      {page}
    </div>
  );
}
