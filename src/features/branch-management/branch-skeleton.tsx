import { KpiRowSkeleton } from "@/components/shared/kpi-card";
import { PageHeader } from "./page-header";
import { Skeleton } from "@/components/ui/skeleton";

export function BranchListSkeleton({ withCards = true }: { withCards?: boolean }) {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      {withCards ? (
        <>
          <KpiRowSkeleton />
          <Skeleton className="h-72 rounded-xl" />
        </>
      ) : null}
      <div className="rounded-xl border bg-card">
        <div className="flex gap-3 border-b p-4">
          <Skeleton className="h-10 w-full max-w-xs" />
          <Skeleton className="h-10 w-32" />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="grid grid-cols-[2fr_1.4fr_1fr_1fr_1fr_1fr] gap-4 border-b p-4 last:border-b-0 max-md:grid-cols-1">
            {Array.from({ length: 6 }, (_, j) => (
              <Skeleton key={j} className="h-8" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** What the page shows before its client screen has loaded: the real heading and the skeleton */
export function BranchesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader page="branches" />
      <BranchListSkeleton />
    </div>
  );
}
