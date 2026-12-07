import { Skeleton } from "@/components/ui/skeleton";

/** The colour of the nth series or slice */
export const SERIES_COLOURS = ["var(--chart-1)", "var(--chart-expense)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const;

/** The same-size skeleton of a chart while its client leaf loads */
export function ChartSkeleton() {
  return <Skeleton className="h-64 w-full rounded-lg" />;
}

export function Legend({ items }: { items: { label: string; colour: string }[] }) {
  return (
    <div aria-hidden="true" className="flex flex-wrap gap-3">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: item.colour }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}
