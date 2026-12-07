import { HeartPulseIcon, PiggyBankIcon, ReceiptTextIcon, TrendingUpIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import type { Currency } from "@/lib/types/financial-accounts";
import { ChangeChip } from "./change-chip";
import { fill, header, kpi } from "./content";
import type { DashboardFigures } from "./figures";
import type { KpiId } from "./layout-store";

export const KPI_LABELS: Record<KpiId, string> = {
  revenue: kpi.revenue,
  expenses: kpi.expenses,
  net_profit: kpi.netProfit,
  health: kpi.health,
};

const ICONS: Record<KpiId, React.ReactNode> = {
  revenue: <TrendingUpIcon />,
  expenses: <ReceiptTextIcon />,
  net_profit: <PiggyBankIcon />,
  health: <HeartPulseIcon />,
};

const BANDS = { poor: kpi.poor, fair: kpi.fair, good: kpi.good } as const;

export function KpiTile({ id, figures, branchName, currency, action }: { id: KpiId; figures: DashboardFigures; branchName: string | null; currency: Currency; action?: React.ReactNode }) {
  if (id === "health") {
    const health = figures.kpi.health;
    if (health.hasScore === false) {
      return (
        <KpiCard label={KPI_LABELS.health} icon={ICONS.health} action={action} value={kpi.noScore}>
          <span>{kpi.noData}</span>
        </KpiCard>
      );
    }
    return (
      <KpiCard label={KPI_LABELS.health} icon={ICONS.health} action={action} value={health.score} unit={fill(kpi.outOf, { band: BANDS[health.band] })}>
        {health.points !== null ? (
          <>
            <ChangeChip value={health.points} digits={0} unit="" />
            <span>{kpi.pointsVsLastMonth}</span>
          </>
        ) : (
          <span>{fill(kpi.basedOn, { branch: branchName ?? header.scopeAll })}</span>
        )}
      </KpiCard>
    );
  }
  const figure = figures.kpi[id];
  return (
    <KpiCard label={figures.allTime ? kpi.allTimeLabels[id] : KPI_LABELS[id]} icon={ICONS[id]} action={action} value={<Money amount={figure.amount.shown} currency={currency} className={id === "net_profit" && figure.amount.shown > 0 ? "text-success" : figure.amount.shown < 0 ? "text-destructive" : undefined} />}>
      {figures.allTime ? <span className="text-xs text-muted-foreground">{kpi.sinceFirst}</span> : figure.change === null ? <span className="text-xs text-muted-foreground">Comparison unavailable</span> : <><ChangeChip value={figure.change} rise={id === "expenses" ? "bad" : "good"} /><span>{kpi.vsLastMonth}</span></>}
    </KpiCard>
  );
}

export function EmptyKpiTile({ id }: { id: KpiId }) {
  return (
    <KpiCard
      label={KPI_LABELS[id]}
      icon={ICONS[id]}
      value={kpi.noData}
    >
      <span>{kpi.noData}</span>
    </KpiCard>
  );
}
