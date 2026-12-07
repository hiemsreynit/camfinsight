"use client";

import { useView } from "@/lib/use-view";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useViewer } from "@/components/layout/use-viewer";
import { useSelection } from "@/lib/branch-selection";
import { amountText } from "./figures";
import { useReportRows } from "./report-rows-provider";
import { latestComplete, reportsFor } from "./report-rows";
import { syncLiveBranches } from "./report-data";
import { resolveReportScope } from "./scope";

export function useReports() {
  const selection = useSelection();
  const viewer = useViewer(selection.branch_id);
  const { rows: businessRows } = useBusinessRows();
  const { params } = useView();
  const store = useReportRows();

  syncLiveBranches(viewer.branches);

  const scope = resolveReportScope(viewer.user, selection.branch_id, viewer.branches);
  const currency = selection.currency;
  const rate = businessRows.business.exchange_rate;
  const branchName = scope.branch_id === null ? null : (viewer.branches.find((branch) => branch.branch_id === scope.branch_id)?.branch_name ?? null);
  const reports = reportsFor(store.rows, scope);

  return {
    ...store,
    viewer,
    scope,
    params,
    currency,
    rate,
    business: businessRows.business,
    branchName,
    ownerName: viewer.user?.user_name || "Business Owner",
    reports,

    latest: latestComplete(reports),
    money: (usd: number | null | undefined, symbol = true) => amountText(usd, currency, rate, { symbol }),
  };
}

export type Reports = ReturnType<typeof useReports>;
