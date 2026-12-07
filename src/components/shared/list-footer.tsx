"use client";

import { Pager, type PagerLabels } from "@/components/shared/pager";
import { fill } from "@/lib/fill";
import type { Page } from "@/lib/page-size";

/** Plurals that don't just lose an "s" */
const SINGULAR: Record<string, string> = { categories: "category", branches: "branch", entries: "entry", sales: "sale" };

/** "Showing 1–1 of 1 items" → "Showing 1–1 of 1 item" */
export function oneOf(text: string): string {
  return text.replace(/ of 1 ([a-z]+)/, (_, noun: string) => ` of 1 ${SINGULAR[noun] ?? (noun.endsWith("s") ? noun.slice(0, -1) : noun)}`);
}

export function ListFooter({
  page,
  showing,
  labels,
  onPageChange,
}: {
  page: Pick<Page<unknown>, "total" | "page" | "page_size">;
  showing: string;
  labels: PagerLabels;
  onPageChange: (page: number) => void;
}) {
  const from = page.total === 0 ? 0 : (page.page - 1) * page.page_size + 1;
  const to = Math.min(page.page * page.page_size, page.total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
      <p className="text-sm text-muted-foreground">{page.total === 1 ? oneOf(fill(showing, { from, to, total: page.total })) : fill(showing, { from, to, total: page.total })}</p>
      <Pager page={page.page} pageCount={Math.ceil(page.total / page.page_size)} onPageChange={onPageChange} labels={labels} />
    </div>
  );
}
