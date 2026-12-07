import { paginate, type Page } from "@/lib/page-size";
import { monthName, monthYear } from "./figures";
import type { Version } from "./report-rows";
import type { ReportStatus, ScopeKey } from "./types";

type Params = { get(name: string): string | null };

export type StatusFilter = "all" | "complete" | "incomplete" | "generating";
export const STATUS_FILTERS: readonly StatusFilter[] = ["all", "complete", "incomplete", "generating"];
export const YEAR = String(new Date().getFullYear());
export const YEAR_NONE = "none";

export type ReportView = { q: string; year: string | null; status: StatusFilter; page: string | null; page_size: string | null };

export function reportView(params: Params): ReportView {
  const year = params.get("year");
  return {
    q: params.get("q") ?? "",
    year: year === YEAR_NONE ? null : year && /^\d{4}$/.test(year) ? year : YEAR,
    status: STATUS_FILTERS.find((value) => value === params.get("status")) ?? "all",
    page: params.get("page"),
    page_size: params.get("page_size"),
  };
}

export type ListRow = { kind: "report"; version: Version } | { kind: "generating"; month: Version["month"]; scope: ScopeKey; started: string; step: number };

/** The period text a row shows and the search reads: "September 2026" */
export const periodText = (row: ListRow): string => {
  const month = row.kind === "report" ? row.version.month : row.month;
  return `${monthName(month)} ${monthYear(month)}`;
};

const statusOf = (row: ListRow): StatusFilter | ReportStatus => (row.kind === "generating" ? "generating" : row.version.status === "COMPLETE" ? "complete" : "incomplete");

export const isFiltered = (view: ReportView) => view.q.trim() !== "" || view.status !== "all" || view.year === null;

/**
 * One row per month and scope: its latest version. Regenerating a month adds a version, and the list would otherwise
 * show the same month twice (both rows open the same report page, where older versions are listed).
 */
export function latestPerMonth(reports: Version[]): Version[] {
  const latest = new Map<string, Version>();
  for (const version of reports) {
    const key = `${version.scope}|${version.month}`;
    const kept = latest.get(key);
    if (!kept || version.version > kept.version) latest.set(key, version);
  }
  return reports.filter((version) => latest.get(`${version.scope}|${version.month}`) === version);
}

/** The rows of the view: the Generating row first, then the reports, newest first; the page is of these */
export function reportList(reports: Version[], generating: Extract<ListRow, { kind: "generating" }> | null, view: ReportView): Page<ListRow> {
  const needle = view.q.trim().toLowerCase();
  const all: ListRow[] = [...(generating ? [generating] : []), ...latestPerMonth(reports).map((version): ListRow => ({ kind: "report", version }))];
  const rows = all.filter((row) => {
    if (needle !== "" && !periodText(row).toLowerCase().includes(needle)) return false;
    if (view.status !== "all" && statusOf(row) !== view.status) return false;
    if (view.year !== null && String(monthYear(row.kind === "report" ? row.version.month : row.month)) !== view.year) return false;
    return true;
  });
  return paginate(rows, view.page, view.page_size);
}

export function reportsMatching(reports: Version[], view: ReportView): Version[] {
  const needle = view.q.trim().toLowerCase();
  return latestPerMonth(reports).filter((version) => {
    if (needle !== "" && !periodText({ kind: "report", version }).toLowerCase().includes(needle)) return false;
    if (view.status === "generating") return false;
    if (view.status !== "all" && statusOf({ kind: "report", version }) !== view.status) return false;
    if (view.year !== null && String(monthYear(version.month)) !== view.year) return false;
    return true;
  });
}
