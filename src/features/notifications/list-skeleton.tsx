import { Skeleton } from "@/components/ui/skeleton";

/** The page while it loads: tabs and filters, then entries shaped like the real ones. `bare` is the entries alone, for a tab that is loading. */
export function ListSkeleton({ rows = 6, bare = false }: { rows?: number; bare?: boolean }) {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      {bare ? null : (
        <div className="flex items-end justify-between gap-4 border-b pb-2">
          <div className="flex gap-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-16" />
            ))}
          </div>
          <div className="flex gap-3">
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-28" />
          </div>
        </div>
      )}
      <div className="flex flex-col">
        <Skeleton className="mb-3 h-5 w-40" />
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex gap-4 border-t py-3.5 pl-4">
            <Skeleton className="hidden h-4 w-11 shrink-0 sm:block" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
