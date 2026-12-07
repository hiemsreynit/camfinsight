import { exportDialog as t, fill } from "./content";
import type { ReportMonth } from "./types";

export const fileNamePart = (value: string): string =>
  value
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, "");

/** `FinSight_MekongMart_2026-10.pdf` for All branches, `FinSight_MekongMart_ToulKork_2026-10.pdf` for a branch */
export const pdfFileName = (business: string, branch: string | null, month: ReportMonth): string =>
  branch === null
    ? fill(t.fileNameAll, { business: fileNamePart(business), month })
    : fill(t.fileNameBranch, { business: fileNamePart(business), branch: fileNamePart(branch), month });

/** `FinSight_MekongMart_reports_2026.csv` */
export const csvFileName = (business: string, year: number | null): string =>
  fill(t.csvName, { business: fileNamePart(business), year: year ?? "all" });
