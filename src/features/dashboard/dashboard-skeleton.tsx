import { Skeleton } from "@/components/ui/skeleton";

function CardShell({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-xl border bg-card p-5 ${className ?? ""}`}>{children}</div>;
}

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <CardShell key={index} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="size-8 rounded-lg" />
            </div>
            <Skeleton className="h-9 w-36" />
            <Skeleton className="h-4 w-32" />
          </CardShell>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <CardShell className="flex flex-col gap-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-52" />
          <Skeleton className="mt-3 h-72 w-full rounded-lg" />
        </CardShell>
        <CardShell className="flex flex-col gap-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-44" />
          <Skeleton className="mt-3 h-72 w-full rounded-lg" />
        </CardShell>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <CardShell key={index} className="flex flex-col gap-3">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-52" />
            <Skeleton className="mt-3 h-24 w-full rounded-lg" />
          </CardShell>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="border-b p-5">
          <Skeleton className="h-5 w-44" />
        </div>
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex items-center gap-6 border-b px-5 py-4 last:border-0">
            <Skeleton className="h-3 w-12 shrink-0" />
            <Skeleton className="h-3 w-40 max-w-full" />
            <Skeleton className="ml-auto hidden h-3 w-24 sm:block" />
            <Skeleton className="h-3 w-20 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
