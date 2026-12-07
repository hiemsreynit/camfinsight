import { KpiRowSkeleton } from "@/components/shared/kpi-card";
import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton({ cards = 0, rows = 6 }: { cards?: number; rows?: number }) {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      {cards > 0 ? (
        <KpiRowSkeleton count={cards} />
      ) : null}
      <div className="rounded-xl border bg-card">
        <div className="flex gap-3 border-b p-4">
          <Skeleton className="h-10 w-full max-w-xs" />
          <Skeleton className="h-10 w-32" />
          <Skeleton className="h-10 w-32 max-sm:hidden" />
        </div>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr] gap-4 border-b p-4 last:border-b-0 max-md:grid-cols-1">
            {Array.from({ length: 6 }, (_, j) => (
              <Skeleton key={j} className="h-8" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The skeleton of a detail page: a row of cards, then a card and a narrower one beside it */
export function DetailSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <KpiRowSkeleton count={cards} />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-48 rounded-xl" />
      </div>
    </div>
  );
}

/** The skeleton of a row of cards (a page's KPI cards load apart from its lists) */
export function CardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <KpiRowSkeleton count={count} />
  );
}

/** The skeleton of the rows inside a card */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid grid-cols-[2fr_1fr_1fr_1fr] gap-4 border-b p-4 last:border-b-0 max-md:grid-cols-1">
          {Array.from({ length: 4 }, (_, j) => (
            <Skeleton key={j} className="h-8" />
          ))}
        </div>
      ))}
    </div>
  );
}
