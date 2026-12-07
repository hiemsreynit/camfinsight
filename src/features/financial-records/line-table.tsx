"use client";

import { LinkIcon, UnlinkIcon } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { MatchStatus } from "@/lib/types/reconciliations";
import { cn } from "@/lib/utils";
import { fill, workspace } from "./content";
import { toneOf } from "./rules";
import type { LineView } from "./financial-service";

export type LineTab = "todo" | "suggested" | "unmatched" | "matched" | "discrepancy" | "excluded";
export const LINE_TABS: readonly LineTab[] = ["todo", "suggested", "unmatched", "matched", "discrepancy", "excluded"];
export const lineTabOf = (value: string | null): LineTab => LINE_TABS.find((tab) => tab === value) ?? "todo";

const IN_TAB: Record<LineTab, readonly MatchStatus[]> = {
  todo: ["SUGGESTED", "UNMATCHED"],
  suggested: ["SUGGESTED"],
  unmatched: ["UNMATCHED"],
  matched: ["MATCHED", "ACCEPTED"],
  discrepancy: ["DISCREPANCY"],
  excluded: ["EXCLUDED"],
};
export const linesInTab = (views: LineView[], tab: LineTab) => views.filter((view) => IN_TAB[tab].includes(view.line.match_status));

/** A signed amount as text for the dialogs' subtitles */
export const signed = (amount: number, currency: Currency) => `${amount >= 0 ? "+" : "−"}${formatMoney(Math.abs(amount), currency)}`;

export function SignedMoney({ amount, currency, className }: { amount: number; currency: Currency; className?: string }) {
  return (
    <span className={cn("font-numeric tabular-nums", amount >= 0 && "text-success", amount < 0 && "text-destructive", className)}>
      {amount >= 0 ? "+" : "−"}
      {formatMoney(Math.abs(amount), currency)}
    </span>
  );
}

/** The bank writes one long sentence per line; the first part says what it was, the rest is reference detail */
export function splitLine(description: string): { title: string; detail: string } {
  const at = description.search(/\s+ON\s+\w{3}\s+\d{1,2},\s+\d{4}|\s+ORIGINAL AMOUNT\b|\s+REF#/i);
  if (at <= 0) return { title: description, detail: "" };
  return { title: description.slice(0, at).trim(), detail: description.slice(at).trim() };
}

export const recordName = (view: LineView) => view.record?.description ?? view.record?.reference_number ?? view.record?.transaction_id ?? "";

function RecordCell({ view, categoryName }: { view: LineView; categoryName: (id: string) => string }) {
  if (!view.record) return <span className="text-muted-foreground">{workspace.noRecord}</span>;
  return (
    <span className="flex min-w-0 flex-col [overflow-wrap:break-word]">
      <span data-slot="record-name" className="text-sm font-medium">{view.record.description ?? recordName(view)}</span>
      <span className="text-xs text-muted-foreground">{fill(workspace.inCamFinSight, { category: categoryName(view.record.category_id) })}</span>
    </span>
  );
}

function LineName({ view }: { view: LineView }) {
  const { title, detail } = splitLine(view.line.description);
  return (
    <span className="flex min-w-0 flex-col gap-0.5 wrap-anywhere">
      <span data-slot="line-name" className="text-sm font-medium">{title}</span>
      <span className="text-xs text-muted-foreground">{formatDay(view.line.line_date)}</span>
      {detail ? <span title={detail} className="block truncate text-xs text-muted-foreground/70">{detail}</span> : null}
    </span>
  );
}

function LinkMark({ status }: { status: MatchStatus }) {
  const Icon = status === "MATCHED" || status === "ACCEPTED" || status === "SUGGESTED" ? LinkIcon : UnlinkIcon;
  return <Icon aria-hidden="true" className={cn("size-4", status === "SUGGESTED" && "text-chart-4", (status === "MATCHED" || status === "ACCEPTED") && "text-success", (status === "UNMATCHED" || status === "DISCREPANCY") && "text-chart-3", status === "EXCLUDED" && "text-muted-foreground")} />;
}

export function LineTable({ views, currency, categoryName, actions }: { views: LineView[]; currency: Currency; categoryName: (id: string) => string; actions?: (view: LineView) => React.ReactNode }) {
  const tint = (status: MatchStatus) => (status === "UNMATCHED" ? "shadow-[inset_3px_0_0_var(--color-chart-3)]" : status === "DISCREPANCY" ? "bg-destructive/5 shadow-[inset_3px_0_0_var(--color-destructive)]" : undefined);
  return (
    <>
      <div className="hidden md:block">
        <Table className="min-w-[44rem] [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4">
          <TableHeader>
            <TableRow>
              <TableHead scope="col">{workspace.columnLine}</TableHead>
              <TableHead scope="col" className="text-right">{workspace.columnAmount}</TableHead>
              <TableHead scope="col"><span className="sr-only">{workspace.link}</span></TableHead>
              <TableHead scope="col">{workspace.columnRecord}</TableHead>
              <TableHead scope="col">{workspace.columnMatch}</TableHead>
              <TableHead scope="col"><span className="sr-only">{workspace.columnActions}</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {views.map((view) => (
              <TableRow key={view.line.statement_line_id} data-row={view.line.statement_line_id} data-status={view.line.match_status} className={tint(view.line.match_status)}>
                <TableCell className="w-[38%] max-w-0 whitespace-normal wrap-anywhere">
                  <LineName view={view} />
                </TableCell>
                <TableCell className="text-right"><SignedMoney amount={view.line.amount} currency={currency} /></TableCell>
                <TableCell><LinkMark status={view.line.match_status} /></TableCell>
                <TableCell className="min-w-72 whitespace-normal"><RecordCell view={view} categoryName={categoryName} /></TableCell>
                <TableCell className="w-px whitespace-nowrap"><StatusBadge tone={toneOf(view.line.match_status)}>{workspace.lineStatus[view.line.match_status]}</StatusBadge></TableCell>
                <TableCell className="w-px"><div className="flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">{actions?.(view)}</div></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="divide-y md:hidden">
        {views.map((view) => (
          <li key={view.line.statement_line_id} data-row={view.line.statement_line_id} data-status={view.line.match_status} className={cn("flex flex-col gap-3 p-4", tint(view.line.match_status))}>
            <div className="flex items-start justify-between gap-2">
              <LineName view={view} />
              <SignedMoney amount={view.line.amount} currency={currency} className="shrink-0 text-sm" />
            </div>
            <div className="flex items-start gap-2 text-sm">
              <LinkMark status={view.line.match_status} />
              <RecordCell view={view} categoryName={categoryName} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={toneOf(view.line.match_status)}>{workspace.lineStatus[view.line.match_status]}</StatusBadge>
              {actions?.(view)}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

