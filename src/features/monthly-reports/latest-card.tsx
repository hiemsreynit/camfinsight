"use client";

import Link from "next/link";
import { ArrowRightIcon, DownloadIcon, FileCheck2Icon, SparklesIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { renderText, textFor } from "./ai-text";
import { latest as t } from "./content";
import { margin, monthName, monthYear } from "./figures";
import { monthFigures } from "./report-data";
import type { Version } from "./report-rows";
import type { Reports } from "./use-reports";

export function LatestCard({ reports, onExport }: { reports: Reports; onExport?: (version: Version) => void }) {
  const { latest, scope, currency, rate, money, branchName } = reports;
  if (scope.key === null) return null;
  const scopeText = scope.kind === "all" ? "all branches" : (branchName ?? "");
  return (
    <section data-slot="latest-card" aria-labelledby="latest-title" className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="latest-title" className="text-base font-semibold">
              {t.heading}
            </h2>
            {latest ? <StatusBadge tone="success">{t.complete}</StatusBadge> : null}
          </div>
          {latest ? (
            <p className="text-sm text-muted-foreground">
              {monthName(latest.month)} {monthYear(latest.month)} · {scopeText}
            </p>
          ) : null}
        </div>
        {latest ? (
          <Link href={`/monthly-reports/${latest.month}`} className={cn(buttonVariants({ variant: "link" }), "h-10 px-0 text-sm")}>
            {t.open}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      {latest ? (
        (() => {
          const figures = monthFigures[scope.key!][latest.month];
          const text = textFor(scope.key!, latest.month, latest.variant);
          return (
            <>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                {[
                  [t.revenue, money(figures.revenue), ""],
                  [t.expenses, money(figures.expenses), ""],
                  [t.netProfit, money(figures.net_profit), "text-success"],
                  [t.margin, `${margin(figures).toFixed(1)}%`, ""],
                ].map(([label, value, tone]) => (
                  <div key={label} className="flex min-w-0 flex-col gap-0.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className={cn("font-numeric text-base font-medium whitespace-nowrap tabular-nums", tone)}>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="flex flex-col gap-2 border-t pt-3">
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                  <SparklesIcon aria-hidden="true" className="size-3" />
                  {t.aiSummary}
                </span>
                {text ? <p className="text-sm">{renderText(text.why, text.values, currency, rate)}</p> : null}
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button type="button" variant="outline" className="h-10 flex-1 px-3" onClick={onExport ? () => onExport(latest) : undefined}>
                  <DownloadIcon aria-hidden="true" />
                  {t.exportPdf}
                </Button>
                <Link href="/advisor" className={cn(buttonVariants({ variant: "outline" }), "h-10 flex-1 px-3")}>
                  <SparklesIcon aria-hidden="true" />
                  {t.askAdvisor}
                </Link>
              </div>
            </>
          );
        })()
      ) : (
        <EmptyState icon={<FileCheck2Icon />} title={t.emptyTitle} text={t.emptyText} />
      )}
    </section>
  );
}
