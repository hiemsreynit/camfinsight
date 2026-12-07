"use client";

import { Building2Icon, ReceiptTextIcon, TrophyIcon, UsersIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { NO_FIGURE } from "@/lib/money";
import { deriveManagerStatus } from "@/lib/branch-helpers";
import type { BusinessRows } from "@/lib/business-rows";
import { ChangeIndicator } from "@/components/shared/change-indicator";
import { cards, fill } from "./content";
import type { BranchKpiSummary } from "./actions";

export function BranchKpis({
  rows,
  liveSummary,
}: {
  rows: BusinessRows;
  liveSummary?: BranchKpiSummary | null;
}) {
  const highestRevenue = liveSummary?.highestRevenue;
  const highestExpenses = liveSummary?.highestExpenses;
  const monthName = liveSummary?.month ?? "—";

  const activeBranches = rows.branches.filter((branch) => branch.is_active).length;
  const deactivatedBranches = rows.branches.length - activeBranches;

  const statuses = rows.managers.filter((row) => !row.user.deleted_at).map((row) => deriveManagerStatus(row));
  const activeManagers = statuses.filter((s) => s === "ACTIVE" || s === "AWAITING_PASSWORD_CHANGE").length;
  const invited = statuses.filter((s) => s === "PENDING_ACTIVATION" || s === "INVITATION_EXPIRED").length;
  const deactivated = statuses.filter((s) => s === "DEACTIVATED").length;

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label={cards.activeBranches} value={activeBranches} icon={<Building2Icon />}>
        {deactivatedBranches > 0 ? fill(cards.deactivatedCount, { count: deactivatedBranches }) : cards.allActive}
      </KpiCard>
      <KpiCard label={cards.activeManagers} value={activeManagers} icon={<UsersIcon />}>
        {fill(cards.invitedAndDeactivated, { invited, deactivated })}
      </KpiCard>
      <KpiCard label={fill(cards.highestRevenue, { month: monthName })} value={highestRevenue ? <Money amount={highestRevenue.amount} /> : NO_FIGURE} icon={<TrophyIcon />}>
        {highestRevenue ? <>{highestRevenue.change === null ? null : <ChangeIndicator change={highestRevenue.change} />}<span>{highestRevenue.branch_name}</span></> : null}
      </KpiCard>
      <KpiCard label={fill(cards.highestExpenses, { month: monthName })} value={highestExpenses ? <Money amount={highestExpenses.amount} /> : NO_FIGURE} icon={<ReceiptTextIcon />}>
        {highestExpenses ? <>{highestExpenses.change === null ? null : <ChangeIndicator change={highestExpenses.change} rise="bad" />}<span>{highestExpenses.branch_name}</span></> : null}
      </KpiCard>
    </div>
  );
}
