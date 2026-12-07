"use client";

import { DownloadIcon, FileTextIcon, SearchXIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { Button } from "@/components/ui/button";
import { orderBranches } from "@/lib/branch-helpers";
import { setSelectedBranch, useSelection } from "@/lib/branch-selection";
import { useView } from "@/lib/use-view";
import { SearchBox } from "./search-box";
import { all, fill, list } from "./content";
import { csvFileName } from "./file-name";
import { reportsCsv, type CsvRow } from "./csv";
import { monthName, monthYear } from "./figures";
import { isFiltered, reportList, reportsMatching, reportView, STATUS_FILTERS, YEAR_NONE, type ListRow } from "./queries";
import { ReportsTable } from "./reports-table";
import { stampOf } from "./report-rows";
import { monthFigures, scopeName } from "./report-data";
import type { Version } from "./report-rows";
import type { GenerateRequest } from "./generate-dialog";
import type { Reports } from "./use-reports";

const STATUS_LABEL = { all: all.allStatuses, complete: list.complete, incomplete: list.incomplete, generating: list.generatingStatus } as const;

function BranchFilterMenu({ reports }: { reports: Reports }) {
  const { branch_id } = useSelection();
  const active = orderBranches(reports.viewer.branches.filter((branch) => branch.is_active));
  const chosen = active.find((branch) => branch.branch_id === branch_id);
  return (
    <FilterMenu
      triggerLabel={fill(all.branchLabel, { branch: chosen?.branch_name ?? list.allBranches })}
      value={chosen?.branch_id ?? ""}
      options={[{ value: "", label: list.allBranches }, ...active.map((branch) => ({ value: branch.branch_id, label: branch.branch_name }))]}
      onChange={(next) => setSelectedBranch(next === "" ? null : next)}
    />
  );
}

export function ReportsList({ reports, onGenerate, onExport }: { reports: Reports; onGenerate: (month: GenerateRequest["month"]) => void; onExport: (version: Version) => void }) {
  const view = useView();
  const current = reportView(view.params);
  const { scope, run, currency, rate, business } = reports;

  const generating: Extract<ListRow, { kind: "generating" }> | null =
    run !== null && scope.key === run.scope ? { kind: "generating", month: run.month, scope: run.scope, started: run.started, step: run.step } : null;
  const page = reportList(reports.reports, generating, current);
  const years = [...new Set(reports.reports.map((version) => String(monthYear(version.month))))].sort((a, b) => b.localeCompare(a));
  const filtered = isFiltered(current);
  const scopeText = scope.key === null ? "" : scopeName(scope.key);

  function exportList() {
    const rows: CsvRow[] = reportsMatching(reports.reports, current).map((version) => {
      const figures = monthFigures[scope.key!][version.month];
      const stamp = stampOf(version.generated_at);
      return {
        period: `${monthName(version.month)} ${monthYear(version.month)}`,
        scope: scopeText,
        status: version.status === "COMPLETE" ? list.complete : list.incomplete,
        revenue: figures.revenue,
        expenses: figures.expenses,
        net_profit: figures.net_profit,
        missing: version.missing === null ? "Details unavailable" : version.missing === 0 ? "—" : version.missing === 1 ? list.missingOne : fill(list.missingMany, { count: version.missing }),
        generated: `${stamp.date}, ${stamp.time}`,
      };
    });
    const csv = reportsCsv(rows, currency, rate, {
      period: all.csvPeriod,
      scope: all.csvScope,
      status: list.status,
      revenue: fill(list.revenue, { currency }),
      expenses: fill(list.expenses, { currency }),
      net_profit: fill(list.netProfit, { currency }),
      missing: list.missing,
      generated: list.generated,
    });
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = csvFileName(business.business_name, current.year ? Number(current.year) : null);
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section data-slot="all-reports" aria-labelledby="reports-title" className="overflow-hidden rounded-xl border bg-card">
      <h2 id="reports-title" className="px-4 pt-4 text-base font-semibold">
        {all.title}
      </h2>
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchBox label={all.search} q={current.q} onSearch={view.setSearch} />
        <FilterMenu
          triggerLabel={fill(all.yearLabel, { year: current.year ?? all.yearAll })}
          value={current.year ?? ""}
          defaultValue={String(new Date().getFullYear())}
          options={[...years.map((year) => ({ value: year, label: year })), { value: "", label: all.yearAll }]}
          onChange={(next) => view.set({ year: next === "" ? YEAR_NONE : next })}
        />
        <FilterMenu
          triggerLabel={fill(all.statusLabel, { status: STATUS_LABEL[current.status] })}
          value={current.status}
          options={STATUS_FILTERS.map((value) => ({ value, label: STATUS_LABEL[value] }))}
          onChange={(next) => view.set({ status: next === "all" ? null : next })}
        />
        {scope.locked || !reports.viewer.ready ? null : <BranchFilterMenu reports={reports} />}
        <Button type="button" variant="outline" className="h-10 px-4 sm:ml-auto" onClick={exportList}>
          <DownloadIcon aria-hidden="true" />
          {all.exportList}
        </Button>
      </div>
      {page.total === 0 && !filtered ? (
        // No filter left anything out: there is simply no report yet
        <EmptyState icon={<FileTextIcon />} title={all.noneYet} text={all.noneYetText} />
      ) : page.total === 0 ? (
        <EmptyState icon={<SearchXIcon />} title={all.noMatch}>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set({ q: null, status: null, year: null })}>
            {all.clearFilters}
          </Button>
        </EmptyState>
      ) : (
        <>
          <ReportsTable reports={reports} rows={page.rows} onRegenerate={(version) => onGenerate(version.month)} onExport={onExport} />
          <ListFooter page={page} showing={all.showing} labels={{ pagination: all.pagination, previous: all.previous, next: all.next }} onPageChange={view.setPage} />
        </>
      )}
      {filtered || page.total > 0 ? <p className="border-t px-4 py-3 text-sm text-muted-foreground">{all.definition}</p> : null}
    </section>
  );
}
