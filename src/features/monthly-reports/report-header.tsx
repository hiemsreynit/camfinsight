"use client";

import Link from "next/link";
import { DownloadIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { report as t, fill } from "./content";
import { daysIn, monthName, monthShort, monthYear } from "./figures";
import { stampOf, type Version } from "./report-rows";
import { scopeName } from "./report-data";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";

export type ReportTab = "summary" | "pl" | "insights" | "completeness";

export function ReportHeader({
  reports,
  version,
  tab,
  onTab,
  insights,
  showRegenerate,
  onRegenerate,
  onExport,
}: {
  reports: Reports;
  version: Version;
  tab: ReportTab;
  onTab: (tab: ReportTab) => void;
  insights: number;
  showRegenerate: boolean;
  onRegenerate: () => void;
  onExport?: () => void;
}) {
  const { currency, run } = reports;
  const stamp = stampOf(version.generated_at);
  const complete = version.status === "COMPLETE";
  const scopeText = version.scope === ALL_SCOPE ? scopeName(ALL_SCOPE) : fill(t.subtitleBranch, { branch: scopeName(version.scope) });
  const period = fill(t.period, { day: daysIn(version.month), month: monthShort(version.month), year: monthYear(version.month) });
  const heading = fill(t.title, { month: monthName(version.month), year: monthYear(version.month) });
  const count = (n: number | null) => (n === null || n === 0 ? null : <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs tabular-nums">{n}</span>);
  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb aria-label={t.breadcrumb}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/monthly-reports" className="inline-flex h-10 items-center" />}>{t.breadcrumbRoot}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>
              {monthName(version.month)} {monthYear(version.month)}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
              {heading}
            </h1>
            <StatusBadge tone={complete ? "success" : "warning"}>{complete ? t.complete : t.incomplete}</StatusBadge>
            <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
              <SparklesIcon aria-hidden="true" className="size-3" />
              {t.aiSummary}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{fill(t.subtitle, { scope: scopeText, period, date: stamp.date, time: stamp.time, currency })}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {showRegenerate ? (
            <Button type="button" variant="outline" className="h-10 px-4" disabled={run !== null} onClick={onRegenerate}>
              <RefreshCwIcon aria-hidden="true" />
              {t.regenerate}
            </Button>
          ) : null}
          <Button type="button" className="h-10 px-4" onClick={onExport}>
            <DownloadIcon aria-hidden="true" />
            {t.exportPdf}
          </Button>
        </div>
      </div>
      <Tabs value={tab} onValueChange={(next) => onTab(next as ReportTab)}>
        <TabsList variant="line" aria-label={t.tabs} className="h-12 w-full justify-start overflow-x-auto border-b">
          <TabsTrigger value="summary" className="min-h-10 px-3">
            {t.tabSummary}
          </TabsTrigger>
          <TabsTrigger value="pl" className="min-h-10 px-3">
            {t.tabPl}
          </TabsTrigger>
          <TabsTrigger value="insights" className="min-h-10 px-3">
            {t.tabInsights}
            {count(insights)}
          </TabsTrigger>
          <TabsTrigger value="completeness" className="min-h-10 px-3">
            {t.tabCompleteness}
            {count(version.missing)}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
}
