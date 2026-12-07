import { KpiRowSkeleton } from "@/components/shared/kpi-card";
import { Skeleton } from "@/components/ui/skeleton";
import { header } from "./content";

export function ReportsSkeleton({ heading = header.title, kind = "overview", withHeading = true }: { heading?: string; kind?: "overview" | "all" | "report"; /** False under a screen that already shows its heading */ withHeading?: boolean }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      {withHeading ? (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          {heading ? <h1 className="text-2xl font-semibold">{heading}</h1> : <Skeleton className="h-8 w-64" />}
          <Skeleton className="h-5 w-full max-w-2xl" />
        </div>
        <Skeleton className="h-10 w-40" />
      </div>
      ) : null}
      {kind === "overview" ? (
        <>
          <Skeleton className="h-32 w-full rounded-xl" />
          <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <Skeleton className="h-96 rounded-xl" />
            <Skeleton className="h-96 rounded-xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </>
      ) : kind === "all" ? (
        <>
          <Skeleton className="h-10 w-full max-w-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </>
      ) : (
        <>
          <Skeleton className="h-10 w-full max-w-md" />
          <KpiRowSkeleton className="grid-cols-2 gap-4 lg:grid-cols-4" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </>
      )}
    </div>
  );
}
