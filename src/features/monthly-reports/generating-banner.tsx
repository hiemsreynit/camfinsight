"use client";

import { Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { banner, fill } from "./content";
import { monthName, monthYear } from "./figures";
import type { Reports } from "./use-reports";

export function GeneratingBanner({ reports }: { reports: Reports }) {
  const { run, scope, cancelRun } = reports;
  if (run === null || scope.key !== run.scope) return null;
  return (
    <section data-slot="generating-banner" role="status" className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-accent/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Loader2Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-sm font-semibold">{fill(banner.generatingTitle, { month: monthName(run.month), year: monthYear(run.month) })}</h2>
          <p className="text-sm text-muted-foreground">{banner.generatingText}</p>
        </div>
      </div>
      <Button type="button" variant="link" className="h-auto shrink-0 self-start p-0 text-sm sm:self-center" onClick={cancelRun}>
        {banner.cancel}
      </Button>
    </section>
  );
}
