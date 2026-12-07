import { Skeleton } from "@/components/ui/skeleton";

export function SettingsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="flex items-center gap-4 border-b bg-accent/40 p-5">
          <Skeleton className="size-20 shrink-0 rounded-full" />
          <div className="flex min-w-0 flex-col gap-2">
            <Skeleton className="h-5 w-40 max-w-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </div>
        </div>
        <div className="divide-y px-5">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="py-4">
              <Skeleton className="h-6 w-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** What a Settings page shows in its `<Suspense>` fallback: the page's heading place and the card */
export function SettingsFallback() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      <Skeleton className="h-8 w-48" />
      <SettingsSkeleton />
    </div>
  );
}
