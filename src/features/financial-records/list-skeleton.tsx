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

/** The skeleton of a detail page: a strip of figures, then two columns */
export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}

/** The skeleton of a form page */
export function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-72 rounded-xl" />
      <Skeleton className="h-56 rounded-xl" />
    </div>
  );
}
