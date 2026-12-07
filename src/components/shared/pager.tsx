"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PagerLabels = { pagination: string; previous: string; next: string };

/** The page numbers to show: all of them up to seven, otherwise the ends and the neighbours of the current page, with gaps as `null` */
function windowOf(page: number, count: number): (number | null)[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const wanted = new Set([1, count, page - 1, page, page + 1]);
  const pages = [...wanted].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  pages.forEach((n, i) => {
    if (i > 0 && n - pages[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

export function Pager({
  page,
  pageCount,
  onPageChange,
  labels,
  className,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  labels: PagerLabels;
  className?: string;
}) {
  const last = Math.max(1, pageCount);
  return (
    <nav aria-label={labels.pagination} className={cn("flex max-w-full flex-wrap items-center gap-1", className)}>
      <Button
        type="button"
        variant="ghost"
        className="size-10"
        aria-label={labels.previous}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeftIcon aria-hidden="true" />
      </Button>
      {windowOf(page, last).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-muted-foreground">
            …
          </span>
        ) : (
          <Button
            key={n}
            type="button"
            variant="ghost"
            className={cn("size-10 font-numeric tabular-nums", n === page && "bg-accent text-accent-foreground")}
            aria-current={n === page ? "page" : undefined}
            onClick={() => onPageChange(n)}
          >
            {n}
          </Button>
        ),
      )}
      <Button
        type="button"
        variant="ghost"
        className="size-10"
        aria-label={labels.next}
        disabled={page >= last}
        onClick={() => onPageChange(page + 1)}
      >
        <ChevronRightIcon aria-hidden="true" />
      </Button>
    </nav>
  );
}
