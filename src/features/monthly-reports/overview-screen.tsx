"use client";

import { FileBarChartIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ScreenLoad } from "@/components/shared/screen-load";
import { states } from "./content";
import { GenerateBanner } from "./generate-banner";
import { GeneratingBanner } from "./generating-banner";
import { LatestCard } from "./latest-card";
import { MonthsCard } from "./months-card";
import { ReportsList } from "./reports-list";
import { ReportsSkeleton } from "./reports-skeleton";
import type { Version } from "./report-rows";
import type { GenerateRequest } from "./generate-dialog";
import type { Reports } from "./use-reports";
import { currentReportMonth } from "./figures";

export function OverviewScreen({ reports, onGenerate, onExport }: { reports: Reports; onGenerate: (month: GenerateRequest["month"]) => void; onExport: (version: Version) => void }) {
  const { scope } = reports;
  const noReports = scope.kind === "none";

  return (
    <div data-slot="monthly-overview" className="flex flex-col gap-6">
      <ScreenLoad
        state={!reports.viewer.ready || reports.loadState === "loading" ? "loading" : reports.loadState}
        skeleton={<ReportsSkeleton kind="overview" withHeading={false} />}
        errorText="Monthly reports could not be loaded"
        errorHint="Your reports can't be shown until this loads. Please try again."
        retryLabel="Retry"
        onRetry={reports.reload}
      >
        {noReports ? (
          <EmptyState icon={<FileBarChartIcon />} title={states.noData} />
        ) : (
          <>
            <GeneratingBanner reports={reports} />
            <GenerateBanner reports={reports} onOpen={() => onGenerate(currentReportMonth())} />
            {/* Both cards share the row's height, so an empty one doesn't leave a gap beside the other */}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              <MonthsCard reports={reports} />
              <LatestCard reports={reports} onExport={onExport} />
            </div>
            <ReportsList reports={reports} onGenerate={onGenerate} onExport={onExport} />
          </>
        )}
      </ScreenLoad>
    </div>
  );
}
