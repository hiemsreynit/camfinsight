"use client";

import { useState } from "react";
import { notify } from "@/components/shared/toaster";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { ListFooter } from "@/components/shared/list-footer";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { common, importFlow, m, states } from "../content";
import { patchStatementLines, type Env, type ImportDto, type LineDto, type LinesBody, type ReconciliationDto, type Result } from "../banking-service";
import { useBankingMutation } from "../use-banking-api";
import { useBankingRows } from "../banking-rows-provider";

export type StepProps = {
  imp: ImportDto;
  recon: ReconciliationDto | null;
  categories: import("@/lib/types/banking").TransactionCategory[];
  owner: boolean;
  caller_id: string;
  /** The month is signed off, or submitted, or the viewer can't edit it: pickers and actions are read-only */
  readOnly: boolean;
  onSaveDraft: () => void;
  saving: boolean;
};

/** Lines of a step shown at a time, so the page stays one screen and nobody scrolls through hundreds of lines */
export const LINES_PER_PAGE = 8;

/** The page asked for, kept inside what exists (a page that emptied after the last line was dealt with shows the one before) */
export function pageOf<T>(rows: T[], requested: number) {
  const count = Math.max(1, Math.ceil(rows.length / LINES_PER_PAGE));
  const page = Math.min(Math.max(1, requested), count);
  return { rows: rows.slice((page - 1) * LINES_PER_PAGE, page * LINES_PER_PAGE), page, total: rows.length };
}

/** The page buttons under the lines of a step; nothing when everything fits on one page */
export function LinesFooter({ page, total, onPageChange }: { page: number; total: number; onPageChange: (page: number) => void }) {
  if (total <= LINES_PER_PAGE) return null;
  return (
    <ListFooter
      page={{ total, page, page_size: LINES_PER_PAGE }}
      showing={importFlow.showingLines}
      labels={{ pagination: common.pagination, previous: common.previous, next: common.next }}
      onPageChange={onPageChange}
    />
  );
}

export type FailedSave = { transaction_category_id: string | null | undefined; again: () => void };

export function useLineActions({ inline = false }: { inline?: boolean } = {}) {
  const { branch } = useBankingRows();
  const { pending, call } = useBankingMutation();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, FailedSave>>({});
  const without = (current: Record<string, FailedSave>, key: string) => Object.fromEntries(Object.entries(current).filter(([k]) => k !== key));
  function send<T>(key: string, chosen: string | null | undefined, fn: (env: Env) => Result<T>, options: { onOk?: (result: Result<T>) => void; row?: boolean } = {}) {
    setBusy(key);
    call(fn, {
      refresh: !inline,
      onOk: (result) => {
        setBusy(null);
        setFailed((current) => without(current, key));
        options.onOk?.(result);
      },
      onError: (result) => {
        setBusy(null);
        if ((options.row ?? inline) && result.status === 500) {
          setFailed((current) => ({ ...current, [key]: { transaction_category_id: chosen, again: () => send(key, chosen, fn, options) } }));
          return;
        }
        setFailed((current) => without(current, key));
        notify({ title: result.body.message, tone: "error" });
      },
    });
  }
  function apply(body: LinesBody, options: { onOk?: (accepted: number, skipped: number, message: string) => void; quiet?: boolean } = {}) {
    send(body.statement_line_ids.join(","), body.transaction_category_id, (env) => patchStatementLines(env, { ...body, branch_id: body.branch_id ?? branch }), {
      // A save for several lines has no row to carry the error, so it is a toast
      row: inline && body.statement_line_ids.length === 1,
      onOk: (result) => {
        const data = result.body.data!;
        if (!options.quiet && result.body.message) notify({ title: result.body.message, tone: "warning" });
        options.onOk?.(data.accepted, data.skipped, result.body.message);
      },
    });
  }
  const retry = (key: string) => failed[key]?.again();
  return { apply, send, pending, busy, failed, retry };
}

export function LineError({ onRetry, disabled }: { onRetry: () => void; disabled?: boolean }) {
  return (
    <p role="alert" data-slot="line-error" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
      <span>{m.M55}</span>
      <Button type="button" variant="outline" size="sm" className="h-10 px-3" disabled={disabled} onClick={onRetry}>
        {states.tryAgain}
      </Button>
    </p>
  );
}

export function Totals({ items }: { items: { key: string; label: string; value: React.ReactNode; note?: React.ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-2 divide-x divide-y overflow-hidden rounded-xl border bg-card lg:grid-cols-4 lg:divide-y-0" data-slot="totals">
      {items.map((item) => (
        <div key={item.key} data-figure={item.key} className="flex min-w-0 flex-col gap-1 p-4">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="flex flex-wrap items-center gap-2 font-numeric text-xl font-semibold whitespace-nowrap tabular-nums">
            {item.value}
            {item.note}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function TabCount({ label, count }: { label: string; count: number }) {
  return (
    <>
      {label}
      <span className="rounded-full bg-muted px-2 py-0.5 font-numeric text-xs tabular-nums">{count}</span>
    </>
  );
}

const MATCH: Record<LineDto["match_status"], { tone: StatusTone; text: string }> = {
  MATCHED: { tone: "success", text: importFlow.matchMatched },
  NEW: { tone: "success", text: importFlow.matchNew },
  SUGGESTED: { tone: "info", text: importFlow.matchSuggested },
  UNMATCHED: { tone: "warning", text: importFlow.matchUnmatched },
};

export function MatchBadge({ status, className }: { status: LineDto["match_status"]; className?: string }) {
  const match = MATCH[status];
  return (
    <StatusBadge tone={match.tone} className={cn(className)}>
      {match.text}
    </StatusBadge>
  );
}
