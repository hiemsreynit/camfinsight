"use client";

import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { ExportDialog } from "./export-dialog";
import { GenerateDialog, type GenerateRequest } from "./generate-dialog";
import { OverviewScreen } from "./overview-screen";
import type { Version } from "./report-rows";
import { PageHeader } from "./report-toolbar";
import { useReports } from "./use-reports";
import { currentReportMonth } from "./figures";

export function MonthlyReportsScreen() {
  const root = useFocusOnArrival();
  const reports = useReports();
  // The Generate dialog opens from the header, the banner and a row's menu; a transient dialog closes when the page is hidden
  const [request, setRequest] = useTransientDialog<GenerateRequest | null>(null);
  // The Export dialog opens for a report's latest version: from a row's download icon or menu, and from the latest card
  const [exporting, setExporting] = useTransientDialog<Version | null>(null);
  const onGenerate = (month: GenerateRequest["month"]) => setRequest({ month });
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader reports={reports} onGenerate={() => onGenerate(currentReportMonth())} />
      <OverviewScreen reports={reports} onGenerate={onGenerate} onExport={setExporting} />
      <GenerateDialog reports={reports} request={request} onClose={() => setRequest(null)} />
      <ExportDialog reports={reports} target={exporting} onClose={() => setExporting(null)} />
    </div>
  );
}
