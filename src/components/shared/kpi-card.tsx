import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  unit,
  icon,
  action,
  children,
  className,
  keepFigure = false,
}: {
  label: React.ReactNode;
  /** The big figure: text, or a `Money` */
  value: React.ReactNode;
  /** A small suffix beside the value, e.g. USD */
  unit?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  /** The line under the value: a note, or a change with its arrow */
  children?: React.ReactNode;
  className?: string;
  /** An amount and its unit: neither breaks inside, and when they don't fit side by side the unit goes under the amount */
  keepFigure?: boolean;
}) {
  const iconBox = icon ? (
    <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground [&_svg]:size-4">
      {icon}
    </span>
  ) : null;
  return (
    <div
      data-slot="kpi-card"
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-5 text-card-foreground transition-[translate,box-shadow] duration-200 ease-out motion-reduce:transition-none pointer-fine:hover:-translate-y-0.5 pointer-fine:hover:shadow-md motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted-foreground">{label}</p>
        {action ? (
          <div className="flex shrink-0 items-center gap-1">
            {action}
            {iconBox}
          </div>
        ) : (
          iconBox
        )}
      </div>
      <p className={cn("flex items-baseline font-numeric text-3xl font-semibold tabular-nums", keepFigure ? "flex-wrap gap-x-1.5" : "gap-1.5")}>
        {keepFigure ? <span className="whitespace-nowrap">{value}</span> : value}
        {unit ? <span className={cn("text-xs font-medium text-muted-foreground", keepFigure && "whitespace-nowrap")}>{unit}</span> : null}
      </p>
      {children ? <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}

/**
 * A row of KPI cards while they load: outlines shaped like `KpiCard` (label, icon, figure, line), so the page keeps its
 * shape. A plain grey block is nearly invisible on the page background and reads as "nothing is loading".
 */
export function KpiRowSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div aria-hidden="true" data-slot="kpi-row-skeleton" className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-4", className)}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-xl border bg-card p-5">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}
