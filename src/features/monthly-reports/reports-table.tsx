"use client";

import Link from "next/link";
import { DownloadIcon, Loader2Icon, MoreHorizontalIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { banner, fill, list } from "./content";
import { monthName, monthYear } from "./figures";
import type { ListRow } from "./queries";
import { stampOf, type Version } from "./report-rows";
import { monthFigures, scopeName } from "./report-data";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";
import { useRowLink } from "@/lib/use-row-link";

type Props = {
  reports: Reports;
  rows: ListRow[];
  /** The download icon and the menu's Export PDF open the Export dialog (T47) */
  onExport?: (version: Version) => void;
  /** The menu's Regenerate opens the Generate dialog for that month (T32) */
  onRegenerate?: (version: Version) => void;
};

const periodOf = (month: Version["month"]) => `${monthName(month)} ${monthYear(month)}`;

function Period({ row, scope }: { row: ListRow; scope: string }) {
  const month = row.kind === "report" ? row.version.month : row.month;
  const sub = row.kind === "report" && month === "2026-03" ? list.firstMonth : scope;
  return (
    <div className="flex min-w-0 flex-col">
      {row.kind === "report" ? (
        <Link href={`/monthly-reports/${month}`} className="w-fit rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
          {periodOf(month)}
        </Link>
      ) : (
        <span className="font-medium">{periodOf(month)}</span>
      )}
      <span className="text-xs text-muted-foreground">{sub}</span>
    </div>
  );
}

function StatusCell({ row }: { row: ListRow }) {
  if (row.kind === "generating") {
    return (
      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
        {fill(banner.step, { n: row.step, step: banner.steps[row.step - 1] })}
      </span>
    );
  }
  const complete = row.version.status === "COMPLETE";
  return <StatusBadge tone={complete ? "success" : "warning"}>{complete ? list.complete : list.incomplete}</StatusBadge>;
}

const missingText = (version: Version) => (version.missing === null ? "Details unavailable" : version.missing === 0 ? "—" : version.missing === 1 ? list.missingOne : fill(list.missingMany, { count: version.missing }));

function Actions({ version, onExport, onRegenerate, disabled }: { version: Version; onExport?: Props["onExport"]; onRegenerate?: Props["onRegenerate"]; disabled: boolean }) {
  const period = periodOf(version.month);
  return (
    <div className="flex items-center justify-end gap-1">
      <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(list.download, { period })} onClick={onExport ? () => onExport(version) : undefined}>
        <DownloadIcon aria-hidden="true" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-10" aria-label={fill(list.actions, { period })} />}>
          <MoreHorizontalIcon aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem className="h-10" render={<Link href={`/monthly-reports/${version.month}`} />}>
            {list.openReport}
          </DropdownMenuItem>
          <DropdownMenuItem className="h-10" disabled={disabled} onClick={onRegenerate ? () => onRegenerate(version) : undefined}>
            {list.regenerate}
          </DropdownMenuItem>
          <DropdownMenuItem className="h-10" onClick={onExport ? () => onExport(version) : undefined}>
            {list.exportPdf}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function ReportsTable({ reports, rows, onExport, onRegenerate }: Props) {
  const rowLink = useRowLink();
  const { scope, currency, money, run } = reports;
  const scopeText = scope.key === null || scope.key === ALL_SCOPE ? list.allBranches : scopeName(scope.key);
  const head = (key: "revenue" | "expenses" | "netProfit") => fill(list[key], { currency });
  const figuresOf = (row: ListRow) => (scope.key !== null && row.kind === "report" ? monthFigures[scope.key][row.version.month] : null);
  const generated = (row: ListRow) => (row.kind === "report" ? `${stampOf(row.version.generated_at).date}, ${stampOf(row.version.generated_at).time}` : fill(list.startedAt, { time: row.started }));

  return (
    <div data-slot="reports-table" className="flex flex-col">
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">{list.period}</TableHead>
              <TableHead>{list.status}</TableHead>
              <TableHead className="text-right">{head("revenue")}</TableHead>
              <TableHead className="text-right">{head("expenses")}</TableHead>
              <TableHead className="text-right">{head("netProfit")}</TableHead>
              <TableHead>{list.missing}</TableHead>
              <TableHead>{list.generated}</TableHead>
              <TableHead className="w-24 pr-4">
                <span className="sr-only">{list.actionsColumn}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const month = row.kind === "report" ? row.version.month : row.month;
              const figures = figuresOf(row);
              return (
                <TableRow key={row.kind === "report" ? `report-${row.version.scope}-${month}-v${row.version.version}` : `generating-${month}`} data-row={month} {...(row.kind === "report" ? rowLink(`/monthly-reports/${month}`) : {})}>
                  <TableCell className="pl-4">
                    <Period row={row} scope={scopeText} />
                  </TableCell>
                  <TableCell>
                    <StatusCell row={row} />
                  </TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{figures ? money(figures.revenue, false) : "—"}</TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap tabular-nums">{figures ? money(figures.expenses, false) : "—"}</TableCell>
                  <TableCell className="text-right font-numeric whitespace-nowrap text-success tabular-nums">{figures ? money(figures.net_profit, false) : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{row.kind === "report" ? missingText(row.version) : "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{generated(row)}</TableCell>
                  <TableCell className="pr-4">{row.kind === "report" ? <Actions version={row.version} onExport={onExport} onRegenerate={onRegenerate} disabled={run !== null} /> : null}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col md:hidden">
        {rows.map((row) => {
          const month = row.kind === "report" ? row.version.month : row.month;
          const figures = figuresOf(row);
          return (
            <li key={row.kind === "report" ? `report-${row.version.scope}-${month}-v${row.version.version}` : `generating-${month}`} data-row={month} className={cn("flex flex-col gap-3 border-t p-4 first:border-t-0")}>
              <div className="flex items-start justify-between gap-3">
                <Period row={row} scope={scopeText} />
                {row.kind === "report" ? <Actions version={row.version} onExport={onExport} onRegenerate={onRegenerate} disabled={run !== null} /> : null}
              </div>
              <StatusCell row={row} />
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                {(
                  [
                    [head("revenue"), figures ? money(figures.revenue, false) : "—", ""],
                    [head("expenses"), figures ? money(figures.expenses, false) : "—", ""],
                    [head("netProfit"), figures ? money(figures.net_profit, false) : "—", "text-success"],
                    [list.missing, row.kind === "report" ? missingText(row.version) : "—", ""],
                  ] as const
                ).map(([label, value, tone]) => (
                  <div key={label} className="flex min-w-0 flex-col">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className={cn("font-numeric whitespace-nowrap tabular-nums", tone)}>{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">
                {list.generated}: {generated(row)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
