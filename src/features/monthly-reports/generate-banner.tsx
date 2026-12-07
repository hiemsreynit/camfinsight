"use client";

import { ArrowRightIcon, CalendarCheckIcon, SparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { checksFor } from "./checks";
import { banner, fill } from "./content";
import { monthName, monthYear, nextMonth } from "./figures";
import type { Reports } from "./use-reports";

export function CheckBar({ passed, total, className }: { passed: number; total: number; className?: string }) {
  if (total === 0) return <span role="status" className={cn("text-xs text-muted-foreground", className)}>Readiness checks unavailable</span>;
  const done = passed === total;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={passed}
      aria-label={fill("{passed} of {total}", { passed, total })}
      data-state={done ? "complete" : "incomplete"}
      className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}
    >
      <div className={cn("h-full rounded-full", done ? "bg-success" : "bg-chart-3")} style={{ width: `${(passed / total) * 100}%` }} />
    </div>
  );
}

export function GenerateBanner({ reports, onOpen }: { reports: Reports; onOpen: () => void }) {
  const { scope, rows, run } = reports;
  if (scope.key === null) return null;
  const month = new Date().toISOString().slice(0, 7);
  const has = (rows.versions[`${month}|${scope.key}`]?.length ?? 0) > 0;
  if (has) return null;
  if (run !== null && run.scope === scope.key) return null;
  const set = checksFor(month, scope.key, rows.flips);
  const monthText = monthName(month);
  const all = scope.kind === "all";
  const disabled = run !== null;
  // Before a report exists there are no checks to show (they run when it is generated), so no progress line
  const progress = set.total === 0
    ? null
    : set.failed === 0
      ? fill(banner.progressClear, { passed: set.passed, total: set.total })
      : fill(set.failed === 1 ? banner.progressMissing : banner.progressMissingMany, { passed: set.passed, total: set.total, missing: set.failed });
  return (
    <section data-slot="generate-banner" aria-labelledby="generate-banner-title" className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:flex-row sm:items-center">
      <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <CalendarCheckIcon className="size-6" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="generate-banner-title" className="text-lg font-semibold">
            {fill(banner.title, { month: monthText, year: monthYear(month) })}
          </h2>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">{banner.notGenerated}</span>
        </div>
        <p className="text-sm text-muted-foreground">{fill(all ? banner.textAll : banner.textBranch, { next: monthName(nextMonth(month) ?? month) })}</p>
        {progress ? (
          <div className="flex flex-wrap items-center gap-3">
            <CheckBar passed={set.passed} total={set.total} className="w-full max-w-48" />
            <span className={cn("text-sm", set.failed === 0 ? "text-success" : "text-muted-foreground")}>{progress}</span>
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
        <Button type="button" className="h-10 px-4" disabled={disabled} onClick={onOpen}>
          <SparklesIcon aria-hidden="true" />
          {fill(banner.generateMonth, { month: monthText })}
        </Button>
        {set.total > 0 ? (
          <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={onOpen}>
            {set.failed === 0 ? banner.seeChecks : banner.seeMissing}
            <ArrowRightIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </section>
  );
}
