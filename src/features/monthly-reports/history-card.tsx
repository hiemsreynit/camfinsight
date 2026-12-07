"use client";

import Link from "next/link";
import { SparklesIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { completeness as t, fill } from "./content";
import { stampOf, type Version } from "./report-rows";

export function HistoryCard({ versions, shown }: { versions: Version[]; shown: number }) {
  if (versions.length === 0) return null;

  return (
    <section data-slot="history-card" aria-label={t.history} className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <h2 className="text-base font-semibold">{t.history}</h2>
      <ol className="flex flex-col gap-4">
        {versions.map((version, index) => {
          const stamp = stampOf(version.generated_at);
          const latest = index === 0;
          return (
            <li key={version.version} data-version={version.version} className="flex items-start gap-3">
              <span aria-hidden="true" className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <SparklesIcon className="size-4" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col text-sm">
                <span className="font-medium">{fill(t.reportGenerated, { status: version.status === "COMPLETE" ? "Complete" : "Incomplete" })}</span>
                <span className="text-muted-foreground">{`${stamp.date}, ${stamp.time}`}</span>
              </div>
              {version.version === shown ? (
                <span className="self-center text-sm text-muted-foreground">{t.viewing}</span>
              ) : (
                <Link
                  href={latest ? `/monthly-reports/${version.month}` : `/monthly-reports/${version.month}?version=${version.version}`}
                  aria-label={fill(t.viewVersion, { n: version.version })}
                  className={cn(buttonVariants({ variant: "link" }), "h-10 shrink-0 px-0 text-sm")}
                >
                  {t.view}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
