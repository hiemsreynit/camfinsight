"use server";

import { type BusinessSettings } from "@/lib/api/business";
import { getBusinessForViewer, listBranchesForViewer } from "@/lib/api/viewer-business";
import { ApiError } from "@/lib/api/client";
import {
  getDashboardAlerts,
  getDashboardExpensesByCategory,
  getDashboardHealthScore,
  getDashboardIncomeByCategory,
  getDashboardIncomeSpending,
  getDashboardKpis,
  getDashboardPayablesReceivables,
  getDashboardRecentTransactions,
  getDashboardSetupProgress,
  type DashboardAlertsData,
  type DashboardExpensesByCategoryData,
  type DashboardHealthScoreData,
  type DashboardIncomeSpendingData,
  type DashboardKpisData,
  type DashboardPayablesReceivablesData,
  type DashboardRecentTransaction,
  type IncomeSpendingRange,
  type SetupProgressData,
} from "@/lib/api/dashboard";
import { getDashboardLayout, resetDashboardLayout, saveDashboardLayout } from "@/lib/api/dashboard-layout";
import type { Branch } from "@/lib/types/business-and-branches";
import type { AccountLayout, Layout } from "./layout-store";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export type LiveDashboardBundle = {
  business: BusinessSettings;
  branches: Branch[];
  setupProgress: SetupProgressData | null;
  kpis: DashboardKpisData;
  previousKpis: DashboardKpisData | null;
  incomeSpending: DashboardIncomeSpendingData;
  healthScore: DashboardHealthScoreData;
  expensesByCategory: DashboardExpensesByCategoryData;
  /** Null while finance-service has no income-by-category yet: the Income tab then lists nothing */
  incomeByCategory: DashboardExpensesByCategoryData | null;
  alerts: DashboardAlertsData;
  payablesReceivables: DashboardPayablesReceivablesData;
  recentTransactions: DashboardRecentTransaction[];
  /** The user's saved card layout; never fails the dashboard */
  layout: AccountLayout;
};

/** The saved layout, or "unavailable" so the board falls back to this browser's copy rather than failing */
const loadLayout = (): Promise<AccountLayout> =>
  getDashboardLayout().then(
    (layout): AccountLayout => (layout ? { state: "saved", layout } : { state: "none" }),
    (): AccountLayout => ({ state: "unavailable" }),
  );

function previousYearMonth(ym: string): string {
  const [yStr, mStr] = ym.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return ym;
  if (month === 1) return `${year - 1}-12`;
  return `${year}-${String(month - 1).padStart(2, "0")}`;
}

export async function loadDashboardBundleAction(params?: {
  month?: string | null;
  branchId?: string | null;
  range?: IncomeSpendingRange;
}): Promise<ActionResult<LiveDashboardBundle>> {
  const rawBranchId = params?.branchId ?? null;
  const branchId = rawBranchId;
  const month = params?.month ?? null;
  const range = params?.range ?? (month === "all" ? "ALL_TIME" : "LAST_30_DAYS");

  try {
    const [
      business,
      branchesList,
      setupProgress,
      kpis,
      healthScore,
      expensesByCategory,
      incomeByCategory,
      alerts,
      payablesReceivables,
      recentTransactions,
      layout,
    ] = await Promise.all([
      getBusinessForViewer(),
      listBranchesForViewer(),
      // Owner-only in finance-service (the owner's setup checklist): a branch manager gets 403 and simply has no checklist
      getDashboardSetupProgress().catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }),
      getDashboardKpis(month, branchId),
      getDashboardHealthScore(branchId),
      getDashboardExpensesByCategory(month, branchId),
      getDashboardIncomeByCategory(month, branchId).catch(() => null),
      getDashboardAlerts(branchId),
      getDashboardPayablesReceivables(branchId),
      getDashboardRecentTransactions(branchId),
      loadLayout(),
    ]);

    const resolvedMonth = kpis.month || month;
    // The chart follows the month too: a point per day of the month the figures are for (all time: per month)
    const incomeSpending = await getDashboardIncomeSpending(range, branchId, month === "all" ? null : resolvedMonth);
    // Everything so far has no earlier period to compare with
    const previousKpis = resolvedMonth && month !== "all"
      ? await getDashboardKpis(previousYearMonth(resolvedMonth), branchId)
      : null;

    const branches: Branch[] = branchesList;

    return {
      ok: true,
      data: {
        business,
        branches,
        setupProgress,
        kpis,
        previousKpis,
        incomeSpending,
        healthScore,
        expensesByCategory,
        incomeByCategory,
        alerts,
        payablesReceivables,
        recentTransactions,
        layout,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, code: error.code, message: error.message };
    }
    return {
      ok: false,
      code: "UNAVAILABLE",
      message: "We couldn't load your dashboard right now. Please try again.",
    };
  }
}

/** Everything that needs attention (the "View all" page of the dashboard card), with the riel rate for the amounts */
export async function loadAttentionAction(branchId: string | null): Promise<ActionResult<{ alerts: DashboardAlertsData; rate: number }>> {
  try {
    const [alerts, business] = await Promise.all([getDashboardAlerts(branchId), getBusinessForViewer()]);
    return { ok: true, data: { alerts, rate: business.exchange_rate } };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, code: error.code, message: error.message };
    return { ok: false, code: "UNAVAILABLE", message: "We couldn't load what needs attention right now. Please try again." };
  }
}

/** Saves the card order and hidden cards to the user's account (identity-service), for any device */
export async function saveDashboardLayoutAction(layout: Layout): Promise<ActionResult<null>> {
  try {
    await saveDashboardLayout({ cards: [...layout.cards], hidden: [...layout.hidden] });
    return { ok: true, data: null };
  } catch (error) {
    return layoutFailure(error);
  }
}

/** Back to the default layout on the account */
export async function resetDashboardLayoutAction(): Promise<ActionResult<null>> {
  try {
    await resetDashboardLayout();
    return { ok: true, data: null };
  } catch (error) {
    return layoutFailure(error);
  }
}

function layoutFailure(error: unknown): ActionResult<null> {
  if (error instanceof ApiError) return { ok: false, code: error.code, message: error.message };
  return { ok: false, code: "UNAVAILABLE", message: "Your layout couldn't be saved right now." };
}
