import { CoinsIcon, PackageIcon, ShoppingBagIcon, StoreIcon } from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { Money } from "@/components/shared/money";
import { formatQuantity } from "@/lib/format";
import { NO_FIGURE } from "@/lib/money";
import { saleCards } from "./content";
import type { SaleCardFigures } from "./queries";

export function SaleCardsRow({ figures, topItemName }: { figures: SaleCardFigures; topItemName: string | null }) {
  return (
    <div data-slot="sale-cards" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label={saleCards.unitsSold} value={<span data-figure="units">{formatQuantity(figures.units)}</span>} icon={<ShoppingBagIcon />} />
      <KpiCard
        label={saleCards.itemRevenue}
        value={
          <span data-figure="revenue" className="min-w-0 truncate">
            <Money amount={figures.revenue} />
          </span>
        }
        unit={saleCards.usd}
        icon={<CoinsIcon />}
      />
      <KpiCard
        label={saleCards.topItem}
        value={
          <span data-figure="top" className="min-w-0 truncate text-xl" title={topItemName ?? undefined}>
            {topItemName ?? NO_FIGURE}
          </span>
        }
        icon={<PackageIcon />}
      />
      <KpiCard
        label={saleCards.onlineSales}
        value={
          <span data-figure="online" className="min-w-0 truncate">
            <Money amount={figures.online} />
          </span>
        }
        unit={saleCards.usd}
        icon={<StoreIcon />}
      />
    </div>
  );
}
