import { CoinsIcon, PackageCheckIcon, PackageIcon, PackageXIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { fill, itemCards } from "./content";
import type { ItemCardFigures } from "./queries";

export function ItemCards({ figures }: { figures: ItemCardFigures }) {
  return (
    <div data-slot="item-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label={itemCards.activeItems} value={<span data-figure="active">{figures.active}</span>} icon={<PackageCheckIcon />}>
        {fill(itemCards.inactiveCount, { n: figures.inactive })}
      </KpiCard>
      <KpiCard label={itemCards.lowStock} value={<span data-figure="low">{figures.low}</span>} icon={<PackageIcon />} />
      <KpiCard label={itemCards.outOfStock} value={<span data-figure="out">{figures.out}</span>} icon={<PackageXIcon />} />
      <KpiCard
        label={itemCards.stockValue}
        value={
          <span data-figure="value" className="min-w-0 truncate">
            <Money amount={figures.stock_value} />
          </span>
        }
        unit={itemCards.usd}
        icon={<CoinsIcon />}
      />
    </div>
  );
}
