"use client";

import { tidyMissingItems } from "./missing-items";
import { AlertTriangleIcon, CheckCircle2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { report as t } from "./content";
import type { Version } from "./report-rows";

export function StatusBanner({ version, onOpenCompleteness }: { version: Version; onOpenCompleteness: () => void }) {
  const complete = version.status === "COMPLETE";
  const missing = version.details_loaded ? version.missing_items ?? [] : null;
  return (
    <div className="flex flex-col gap-2">
      <div
        data-slot="status-banner"
        data-status={complete ? "complete" : "incomplete"}
        className={cn("flex items-start gap-3 rounded-lg border p-3", complete ? "border-success/40 bg-success/10" : "border-chart-3/40 bg-chart-3/10")}
      >
        {complete ? <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" /> : <AlertTriangleIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-chart-3" />}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <p className="font-medium">{complete ? "Monthly report complete" : t.incompleteTitle}</p>
          {complete ? (
            <p>Every completeness check passed.</p>
          ) : missing && missing.length ? (
            <ul data-slot="missing-list" className="list-disc space-y-0.5 pl-4">
              {tidyMissingItems(missing).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{missing === null ? "Loading what's missing…" : "Some checks didn't pass."}</p>
          )}
        </div>
        <Button type="button" variant="link" className="h-10 shrink-0 px-2 text-sm" onClick={onOpenCompleteness}>
          {complete ? t.viewChecks : t.seeMissingItems}
        </Button>
      </div>
    </div>
  );
}
