"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FileBarChartIcon, SearchXIcon } from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { Button, buttonVariants } from "@/components/ui/button";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { cn } from "@/lib/utils";
import { fill, report as r, states } from "./content";
import { monthName, monthYear } from "./figures";
import { ExportDialog } from "./export-dialog";
import { GenerateDialog, type GenerateRequest } from "./generate-dialog";
import { checksFor } from "./checks";
import { ReviewDialog, type ReviewTarget } from "./review-dialog";
import { ReportHeader, type ReportTab } from "./report-header";
import { ReportToolbar } from "./report-toolbar";
import { reportFor, stampOf, type Version } from "./report-rows";
import { ReportsSkeleton } from "./reports-skeleton";
import { scopeName } from "./report-data";
import { StatusBanner } from "./status-banner";
import { CompletenessTab } from "./completeness-tab";
import { InsightsTab } from "./insights-tab";
import { PlTab } from "./pl-tab";
import { SummaryTab } from "./summary-tab";
import { textFor } from "./ai-text";
import { useReports, type Reports } from "./use-reports";
import { isReportMonth } from "./figures";

export function ReportScreen({ month }: { month: string }) {
  const reports = useReports();
  return <ReportBody key={reports.scope.key ?? "none"} month={month} reports={reports} />;
}

function ReportBody({ month, reports }: { month: string; reports: Reports }) {
  const root = useFocusOnArrival();
  const load = useScreenLoad({ ms: 0, failed: false });
  const [tab, setTab] = useState<ReportTab>("summary");
  const [request, setRequest] = useTransientDialog<GenerateRequest | null>(null);
  const [review, setReview] = useTransientDialog<ReviewTarget | null>(null);
  const [exporting, setExporting] = useTransientDialog<Version | null>(null);
  const { scope, rows, params, viewer, ensureReportLoaded } = reports;
  const asked = Number(params.get("version"));
  const lookup = reportFor(rows, month, scope, Number.isInteger(asked) && asked > 0 ? asked : null);
  const inRange = isReportMonth(month);

  // The report's details are read once the list has loaded (before that the report isn't known, so nothing was read)
  const listLoaded = reports.loadState === "ready";
  useEffect(() => {
    if (inRange && scope.key && listLoaded) {
      void ensureReportLoaded(month, scope.key);
    }
  }, [inRange, month, scope.key, ensureReportLoaded, listLoaded]);

  function openReview() {
    if (lookup.kind !== "ok") return;
    const { month: m, scope: sc } = lookup.report;
    const check = checksFor(m, sc, rows.flips).checks.find((entry) => entry.reviewable);
    if (check) setReview({ month: m, scope: sc, check });
  }

  let body: React.ReactNode;
  // Until the reports are read, a missing report only means "not loaded yet"
  if (lookup.kind !== "ok" && reports.loadState === "loading") {
    body = <ReportsSkeleton kind="report" heading="" />;
  } else if (lookup.kind === "no_reports") {
    body = <EmptyState icon={<FileBarChartIcon />} title={states.noData} />;
  } else if (lookup.kind === "invalid_month") {
    body = (
      <EmptyState icon={<SearchXIcon />} title={states.notFound}>
        <Link href="/monthly-reports" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
          {states.toAllReports}
        </Link>
      </EmptyState>
    );
  } else if (lookup.kind === "missing" && inRange) {
    body = (
      <EmptyState
        icon={<FileBarChartIcon />}
        title={fill(states.noReport, { scope: scope.key ? scopeName(scope.key) : "", month: monthName(month), year: monthYear(month) })}
      >
        <Button type="button" className="h-10 px-4" disabled={reports.run !== null} onClick={() => setRequest({ month })}>
          {states.generateReport}
        </Button>
      </EmptyState>
    );
  } else if (lookup.kind === "ok") {
    const { report, latest } = lookup;
    const insights = textFor(report.scope, report.month, report.variant).insights.length;
    body = (
      <>
        <ReportHeader
          reports={reports}
          version={report}
          tab={tab}
          onTab={setTab}
          insights={insights}
          showRegenerate={report.version === latest.version}
          onRegenerate={() => setRequest({ month: report.month })}
          onExport={() => setExporting(report)}
        />
        {report.version !== latest.version ? (
          <div data-slot="older-version" role="status" className="flex flex-col gap-2 rounded-lg border border-primary/20 bg-accent/50 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
            <p>{fill(r.older, { date: stampOf(report.generated_at).date, time: stampOf(report.generated_at).time })}</p>
            <Link href={`/monthly-reports/${report.month}`} className={cn(buttonVariants({ variant: "link" }), "h-10 shrink-0 px-0 text-sm")}>
              {r.viewLatest}
            </Link>
          </div>
        ) : null}
        <StatusBanner version={report} onOpenCompleteness={() => setTab("completeness")} />
        {tab === "summary" ? <SummaryTab reports={reports} version={report} onTab={setTab} onReview={openReview} /> : null}
        {tab === "completeness" ? <CompletenessTab reports={reports} version={report} versions={lookup.versions} onReview={(check) => setReview({ month: report.month, scope: report.scope, check })} /> : null}
        {tab === "insights" ? <InsightsTab reports={reports} version={report} onReview={openReview} /> : null}
        {tab === "pl" ? <PlTab reports={reports} version={report} onExport={() => setExporting(report)} /> : null}
      </>
    );
  }

  return (
    <div ref={root} data-slot="monthly-report" className="flex flex-col gap-6">
      <ReportToolbar reports={reports} />
      <ScreenLoad
        state={viewer.ready ? load.state : "loading"}
        skeleton={<ReportsSkeleton kind="report" heading="" />}
        errorText=""
        retryLabel=""
        onRetry={() => undefined}
      >
        {body}
      </ScreenLoad>
      <GenerateDialog reports={reports} request={request} onClose={() => setRequest(null)} />
      <ReviewDialog reports={reports} target={review} onClose={() => setReview(null)} />
      <ExportDialog reports={reports} target={exporting} onClose={() => setExporting(null)} />
    </div>
  );
}
