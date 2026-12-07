import { KpiRowSkeleton } from "@/components/shared/kpi-card";
import { Skeleton } from "@/components/ui/skeleton";

export function BankingSkeleton({ cards = 4, rows = 5 }: { cards?: number; rows?: number }) {
  return (
    <div className="flex flex-col gap-6" data-slot="banking-skeleton">
      {cards > 0 ? (
        <KpiRowSkeleton count={cards} className="grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" />
      ) : null}
      <div className="flex flex-col gap-2">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-lg" />
        ))}
      </div>
    </div>
  );
}
