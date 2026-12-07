"use server";

import { revalidatePath } from "next/cache";
import { ApiError, INTERNAL_ERROR } from "@/lib/api/gateway";
import {
  activateBranch,
  activateBranchManager,
  createBranch,
  deactivateBranch,
  deactivateBranchManager,
  deleteBranchManager,
  getBranch,
  inviteBranchManager,
  listBranches,
  listBranchManagers,
  reassignBranchManager,
  resendManagerInvitation,
  setMainBranch,
  updateBranch,
  type Branch,
  type BranchManagerSummary,
  type CreateBranchRequest,
  type InviteBranchManagerRequest,
  type UpdateBranchRequest,
} from "@/lib/api/branches";
import { TRANSACTION_PAGE_MAX, isTransfer, listPostedTransactions } from "@/lib/api/forecasting";
import { fetchRemainingPages } from "@/lib/api/paging";
import { getDashboardIncomeSpending, getDashboardKpis, getDashboardRecentTransactions, type DashboardRecentTransaction } from "@/lib/api/dashboard";
import { revenueShare } from "./rules";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; code: string; message?: string; fields?: Record<string, string>; data?: unknown };

const isTextRecord = (value: unknown): value is Record<string, string> =>
  typeof value === "object" && value !== null && Object.values(value).every((entry) => typeof entry === "string");

async function attempt<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await call() };
  } catch (error) {
    if (error instanceof ApiError) {
      const fields = error.code === "VALIDATION_FAILED" && isTextRecord(error.data) ? error.data : undefined;
      return { ok: false, code: error.code, message: error.message, fields, data: error.data };
    }
    return { ok: false, code: INTERNAL_ERROR, message: error instanceof Error ? error.message : "Internal error" };
  }
}

export async function listBranchesAction(
  status: "all" | "active" | "inactive" = "all",
): Promise<ActionResult<Branch[]>> {
  return attempt(() => listBranches(status));
}

export async function getBranchAction(branchId: string): Promise<ActionResult<Branch>> {
  return attempt(() => getBranch(branchId));
}

export async function getBranchRecentTransactionsAction(branchId: string): Promise<ActionResult<DashboardRecentTransaction[]>> {
  return attempt(async () => {
    const rows = await getDashboardRecentTransactions(branchId);
    if (!Array.isArray(rows) || rows.some((row) => !row.transaction_id || !Number.isFinite(row.original_amount) || !Number.isFinite(row.usd_equivalent))) {
      throw new Error("The dashboard API returned an invalid branch transaction list.");
    }
    return rows;
  });
}

export async function createBranchAction(body: CreateBranchRequest): Promise<ActionResult<Branch>> {
  const result = await attempt(() => createBranch(body));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function updateBranchAction(
  branchId: string,
  body: UpdateBranchRequest,
): Promise<ActionResult<Branch>> {
  const result = await attempt(() => updateBranch(branchId, body));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    revalidatePath(`/branches/${branchId}/edit`);
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function setMainBranchAction(branchId: string): Promise<ActionResult<Branch>> {
  const result = await attempt(() => setMainBranch(branchId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function deactivateBranchAction(branchId: string): Promise<ActionResult<Branch>> {
  const result = await attempt(() => deactivateBranch(branchId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function activateBranchAction(branchId: string): Promise<ActionResult<Branch>> {
  const result = await attempt(() => activateBranch(branchId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath(`/branches/${branchId}`);
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function listBranchManagersAction(): Promise<ActionResult<BranchManagerSummary[]>> {
  return attempt(() => listBranchManagers());
}

export async function inviteBranchManagerAction(
  body: InviteBranchManagerRequest,
): Promise<ActionResult<BranchManagerSummary>> {
  const result = await attempt(() => inviteBranchManager(body));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function reassignBranchManagerAction(
  userId: string,
  branchId: string,
): Promise<ActionResult<BranchManagerSummary>> {
  const result = await attempt(() => reassignBranchManager(userId, { branch_id: branchId }));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function resendManagerInvitationAction(
  userId: string,
): Promise<ActionResult<{ sent: boolean; expires_at?: string } | null>> {
  return attempt(() => resendManagerInvitation(userId));
}

export async function deactivateBranchManagerAction(
  userId: string,
): Promise<ActionResult<BranchManagerSummary>> {
  const result = await attempt(() => deactivateBranchManager(userId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function activateBranchManagerAction(
  userId: string,
): Promise<ActionResult<BranchManagerSummary>> {
  const result = await attempt(() => activateBranchManager(userId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export async function deleteBranchManagerAction(userId: string): Promise<ActionResult<null>> {
  const result = await attempt(() => deleteBranchManager(userId));
  if (result.ok) {
    revalidatePath("/branches");
    revalidatePath("/branches/managers");
  }
  return result;
}

export type BranchComparisonRow = {
  branch_name: string;
  revenue: number;
  expenses: number;
};

export type BranchComparisonData = {
  period: string;
  rows: BranchComparisonRow[];
};

async function allPostedTransactions(params: { from: string; to: string }): Promise<Awaited<ReturnType<typeof listPostedTransactions>>["content"]> {
  const size = TRANSACTION_PAGE_MAX; // finance-service never returns more per page
  const rows: Awaited<ReturnType<typeof listPostedTransactions>>["content"] = [];
  for (let page = 0; page < 100; page++) {
    const response = await listPostedTransactions({ ...params, page, size });
    if (!response || !Array.isArray(response.content)) throw new Error("The transaction API returned an invalid page.");
    rows.push(...response.content);
    if (typeof response.total_pages === "number") {
      if (page + 1 >= response.total_pages) return rows;
      // The first page tells how many there are: read the rest a few at a time instead of one by one
      if (page === 0 && response.total_pages <= 100) {
        const rest = await fetchRemainingPages(response.total_pages, (next) => listPostedTransactions({ ...params, page: next, size }));
        for (const more of rest) {
          if (!more || !Array.isArray(more.content)) throw new Error("The transaction API returned an invalid page.");
          rows.push(...more.content);
        }
        return rows;
      }
    } else if (response.content.length < size) {
      return rows;
    }
  }
  throw new Error("The transaction API exceeded the supported pagination limit.");
}

export async function getCompareBranchesAction(
  range: "october" | "last-3-months" | "year-to-date",
): Promise<ActionResult<BranchComparisonData>> {
  return attempt(async () => {
    const branches = await listBranches("active");
    if (branches.length === 0) {
      return { period: "", rows: [] };
    }

    const now = new Date();
    let fromDate = "";
    const toDate = now.toISOString().slice(0, 10);
    let periodLabel = "";

    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    if (range === "october") {
      const year = now.getFullYear();
      // Current or specific month
      const m = String(now.getMonth() + 1).padStart(2, "0");
      fromDate = `${year}-${m}-01`;
      periodLabel = `${monthNames[now.getMonth()]} ${year}`;
    } else if (range === "last-3-months") {
      const past = new Date(now);
      past.setMonth(past.getMonth() - 2);
      past.setDate(1);
      fromDate = past.toISOString().slice(0, 10);
      periodLabel = `${monthNames[past.getMonth()]} – ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
    } else {
      // year-to-date
      fromDate = `${now.getFullYear()}-01-01`;
      periodLabel = `Jan – ${monthNames[now.getMonth()]} ${now.getFullYear()}`;
    }

    const txs = await allPostedTransactions({ from: fromDate, to: toDate });

    // Map revenue & expenses per branch
    const branchStats: Record<string, { revenue: number; expenses: number }> = {};
    for (const b of branches) {
      branchStats[b.branch_id] = { revenue: 0, expenses: 0 };
    }

    for (const tx of txs) {
      // A till-to-bank deposit is a transfer between own accounts: neither revenue nor expense
      if (tx.status !== "POSTED" || isTransfer(tx) || !tx.branch_id || !branchStats[tx.branch_id]) continue;
      const amount = Number(tx.usd_equivalent);
      if (!Number.isFinite(amount) || amount <= 0) continue;

      if (tx.transaction_type === "INCOME") {
        branchStats[tx.branch_id].revenue = Math.round((branchStats[tx.branch_id].revenue + amount) * 100) / 100;
      } else if (tx.transaction_type === "EXPENSE") {
        branchStats[tx.branch_id].expenses = Math.round((branchStats[tx.branch_id].expenses + amount) * 100) / 100;
      }
    }

    const rows: BranchComparisonRow[] = branches.map((b) => ({
      branch_name: b.branch_name,
      revenue: branchStats[b.branch_id]?.revenue ?? 0,
      expenses: branchStats[b.branch_id]?.expenses ?? 0,
    }));

    return {
      period: periodLabel,
      rows,
    };
  });
}

export type BranchKpiSummary = {
  month: string;
  highestRevenue: {
    amount: number;
    change: number | null;
    branch_name: string;
  } | null;
  highestExpenses: {
    amount: number;
    change: number | null;
    branch_name: string;
  } | null;
  branchFigures: Record<string, BranchFigures>;
};

export type BranchFigures = {
  revenue: number;
  expenses: number;
  net_profit: number;
  /** % change vs last month, as the dashboard API gives it; null when last month had nothing to compare */
  revenue_change: number | null;
  expenses_change: number | null;
  net_profit_change: number | null;
  /** This branch's % of the business's revenue this month; null when the business sold nothing */
  share: number | null;
  /** Points the share moved since last month (worked back from both changes); null when unknown */
  share_change: number | null;
};

export async function getBranchKpisSummaryAction(): Promise<ActionResult<BranchKpiSummary>> {
  return attempt(async () => {
    const branches = await listBranches("all");
    const activeBranches = branches.filter((b) => b.is_active);

    const monthNames = [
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
    ];

    // Fetch dashboard KPIs for each branch first to find the latest active month
    const overallKpis = await getDashboardKpis();
    const resolvedYm = overallKpis.month;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(resolvedYm)) throw new Error("The dashboard API did not return a reporting month.");
    const [, monthPart] = resolvedYm.split("-");
    const curMonth = Number(monthPart) - 1;

    // One branch's figures failing must not fail the others. finance-service caches a business's branches for 10 minutes,
    // so it refuses a branch created a moment ago (BRANCH_ACCESS_DENIED) until then: that branch shows "—" meanwhile.
    const branchKpiResults = await Promise.allSettled(branches.map((b) => getDashboardKpis(resolvedYm, b.branch_id)));

    const curStats: Record<string, { revenue: number; expenses: number; changeRevenue?: number; changeExpenses?: number; changeProfit?: number }> = {};
    const branchFigures: Record<string, BranchFigures> = {};

    for (let i = 0; i < branches.length; i++) {
      const b = branches[i];
      const result = branchKpiResults[i];
      if (result.status === "rejected") continue;
      const bk = result.value;
      curStats[b.branch_id] = {
        revenue: bk.revenue,
        expenses: bk.expenses,
        changeRevenue: bk.revenue_change_percent ?? undefined,
        changeExpenses: bk.expenses_change_percent ?? undefined,
        changeProfit: bk.net_profit_change_percent ?? undefined,
      };
    }

    for (const b of branches) {
      const stats = curStats[b.branch_id];
      if (!stats) continue;
      branchFigures[b.branch_id] = {
        revenue: stats.revenue,
        expenses: stats.expenses,
        net_profit: Math.round((stats.revenue - stats.expenses) * 100) / 100,
        revenue_change: stats.changeRevenue ?? null,
        expenses_change: stats.changeExpenses ?? null,
        net_profit_change: stats.changeProfit ?? null,
        ...revenueShare(stats.revenue, stats.changeRevenue ?? null, overallKpis.revenue, overallKpis.revenue_change_percent ?? null),
      };
    }

    let topRev: BranchKpiSummary["highestRevenue"] = null;
    let topExp: BranchKpiSummary["highestExpenses"] = null;

    const candidates = activeBranches.filter((b) => curStats[b.branch_id]);

    if (candidates.length > 0) {
      let maxRev = -1;
      let maxExp = -1;
      let bestRevBranch: Branch | null = null;
      let bestExpBranch: Branch | null = null;

      for (const b of candidates) {
        const rev = curStats[b.branch_id]?.revenue ?? 0;
        const exp = curStats[b.branch_id]?.expenses ?? 0;
        if (rev > maxRev) {
          maxRev = rev;
          bestRevBranch = b;
        }
        if (exp > maxExp) {
          maxExp = exp;
          bestExpBranch = b;
        }
      }

      if (bestRevBranch) {
        const change = curStats[bestRevBranch.branch_id].changeRevenue ?? null;
        topRev = {
          amount: maxRev,
          change,
          branch_name: bestRevBranch.branch_name,
        };
      }

      if (bestExpBranch) {
        const change = curStats[bestExpBranch.branch_id].changeExpenses ?? null;
        topExp = {
          amount: maxExp,
          change,
          branch_name: bestExpBranch.branch_name,
        };
      }
    }

    return {
      month: monthNames[curMonth],
      highestRevenue: topRev,
      highestExpenses: topExp,
      branchFigures,
    };
  });
}

export async function getBranchIncomeSpendingAction(branchId: string) {
  return attempt(() => getDashboardIncomeSpending("LAST_30_DAYS", branchId));
}

