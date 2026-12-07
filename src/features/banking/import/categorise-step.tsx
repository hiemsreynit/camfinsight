"use client";

import { useRouter } from "next/navigation";
import { shortBankDescription } from "@/lib/bank-description";
import { useState } from "react";
import { ArrowLeftIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { notify } from "@/components/shared/toaster";
import { EmptyState } from "@/components/shared/empty-state";
import { BankingLoad } from "../banking-load";
import { BankingSkeleton } from "../banking-skeleton";
import { Truncated } from "../banking-ui";
import { CategoryPicker, SuggestionLabel } from "../category-picker";
import { common, fill, flow, importFlow, m } from "../content";
import { getStatementLines, ok, patchStatementImport, type LineDto } from "../banking-service";
import { day, signed } from "../uncategorised-screen";
import { useBankingMutation, useBankingRead } from "../use-banking-api";
import { LineError, LinesFooter, MatchBadge, pageOf, TabCount, Totals, useLineActions, type FailedSave, type StepProps } from "./shared";

type Tab = "needs_review" | "all" | "duplicates";

export function CategoriseStep(props: StepProps) {
  const { imp, categories, readOnly } = props;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("needs_review");
  const [pageNo, setPageNo] = useState(1);
  const read = useBankingRead((env) => {
    const get = (t: Tab) => getStatementLines(env, { statement_import_id: imp.statement_import_id, tab: t }).body.data;
    const needs = get("needs_review");
    const all = get("all");
    const dups = get("duplicates");
    if (!all) return getStatementLines(env, { statement_import_id: imp.statement_import_id }) as never;
    return ok({ counts: { needs_review: needs?.total ?? 0, all: all.total, duplicates: dups?.total ?? 0 }, rows: (tab === "needs_review" ? needs : tab === "all" ? all : dups)?.rows ?? [], high: all.rows.filter((l) => l.transaction_category_id === null && l.is_high_confidence).length, uncategorised: all.rows.filter((l) => l.transaction_category_id === null).length });
  });
  const { apply, pending, busy, failed, retry } = useLineActions({ inline: true });
  const step = useBankingMutation();
  const t = imp.totals;

  function acceptHigh() {
    apply({ action: "ACCEPT_SUGGESTION", statement_line_ids: highIds(read.env, imp.statement_import_id) }, {
      quiet: true,
      onOk: (_accepted, skipped, message) => {
        notify({ title: m.M21 });
        if (skipped > 0) notify({ title: message, tone: "warning" });
      },
    });
  }

  function toReview() {
    step.call((env) => patchStatementImport(env, imp.statement_import_id, { current_step: "REVIEW" }), { onOk: () => router.push(`/banking/import/${imp.statement_import_id}?step=review`) });
  }

  return (
    <div className="flex flex-col gap-4">
      <Totals
        items={[
          { key: "lines_read", label: importFlow.linesRead, value: t.lines_read },
          { key: "high_confidence", label: importFlow.highConfidence, value: t.high_confidence },
          { key: "need_review", label: importFlow.needReview, value: t.need_review },
          { key: "duplicates", label: importFlow.duplicatesExcluded, value: t.duplicates_excluded },
        ]}
      />
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => (
          <>
            <Tabs value={tab} onValueChange={(next) => { setTab(next as Tab); setPageNo(1); }}>
              <TabsList variant="line" aria-label={importFlow.tabsLabel} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b">
                {(
                  [
                    ["needs_review", importFlow.tabNeedsReview],
                    ["all", importFlow.tabAll],
                    ["duplicates", importFlow.tabDuplicates],
                  ] as const
                ).map(([value, label]) => (
                  <TabsTrigger key={value} value={value} className="h-10! flex-none gap-2 px-3 data-active:text-primary">
                    <TabCount label={label} count={data.counts[value]} />
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            <div className="rounded-xl border bg-card">
              {data.rows.length === 0 ? (
                <EmptyState title={flow.noLines} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="px-4">{importFlow.colDate}</TableHead>
                      <TableHead>{importFlow.colDescription}</TableHead>
                      <TableHead className="text-right">{fill(importFlow.colAmount, { currency: imp.account_currency })}</TableHead>
                      <TableHead>{importFlow.colCategory}</TableHead>
                      <TableHead>{importFlow.colMatch}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageOf(data.rows, pageNo).rows.map((line) => (
                      <Row key={line.statement_line_id} line={line} categories={categories} readOnly={readOnly || tab === "duplicates"} busy={pending && busy === line.statement_line_id} lost={failed[line.statement_line_id]} onRetry={() => retry(line.statement_line_id)} onSet={(id) => apply({ action: "SET_CATEGORY", statement_line_ids: [line.statement_line_id], transaction_category_id: id }, { quiet: true })} />
                    ))}
                  </TableBody>
                </Table>
              )}
              <LinesFooter page={pageOf(data.rows, pageNo).page} total={data.rows.length} onPageChange={setPageNo} />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={() => router.push(`/banking/import?account=${imp.account_id}&period=${imp.period_month}&from=/banking?tab=imports`)}>
                <ArrowLeftIcon aria-hidden="true" />
                {common.back}
              </Button>
              <div className="flex flex-wrap gap-2 sm:justify-end">
                <Button type="button" variant="outline" className="h-10 px-4" disabled={readOnly || pending || data.high === 0} onClick={acceptHigh}>
                  {fill(importFlow.acceptHigh, { count: data.high })}
                </Button>
                <Button type="button" className="h-10 px-4" disabled={step.pending} onClick={toReview}>
                  {fill(data.uncategorised === 1 ? importFlow.reviewUncategorisedOne : importFlow.reviewUncategorised, { count: data.uncategorised })}
                </Button>
              </div>
            </div>
          </>
        )}
      </BankingLoad>
    </div>
  );
}

function highIds(env: ReturnType<typeof useBankingRead>["env"], importId: string): string[] {
  if (!env) return [];
  return (getStatementLines(env, { statement_import_id: importId, tab: "all" }).body.data?.rows ?? []).filter((l) => l.transaction_category_id === null && l.is_high_confidence).map((l) => l.statement_line_id);
}

function Row({ line, categories, readOnly, busy, lost, onRetry, onSet }: { line: LineDto; categories: StepProps["categories"]; readOnly: boolean; busy: boolean; lost: FailedSave | undefined; onRetry: () => void; onSet: (id: string) => void }) {
  const accepted = line.transaction_category_id !== null;
  return (
    <TableRow data-row={line.statement_line_id}>
      <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{day(line.line_date)}</TableCell>
      <TableCell className="max-w-72">
        <Truncated text={shortBankDescription(line.description).text} full={line.description} className="font-medium" />
        {line.duplicate_of ? <span className="block truncate text-xs text-muted-foreground">{fill(flow.dupOf, { description: line.duplicate_of.description, date: day(line.duplicate_of.line_date) })}</span> : null}
      </TableCell>
      <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", line.amount > 0 && "text-success", line.amount < 0 && "text-destructive")}>{signed(line.amount, line.currency)}</TableCell>
      <TableCell>
        {line.is_duplicate ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <CategoryPicker categories={categories} value={lost?.transaction_category_id ?? line.transaction_category_id ?? line.suggested_category_id} suggested={!accepted && !lost?.transaction_category_id} label={fill(importFlow.categoryFor, { description: line.description })} readOnly={readOnly && accepted} disabled={busy || readOnly} onChange={onSet} />
              <SuggestionLabel line={line} />
            </div>
            {lost ? <LineError disabled={busy} onRetry={onRetry} /> : null}
          </>
        )}
      </TableCell>
      <TableCell>{line.is_duplicate ? null : <MatchBadge status={line.match_status} />}</TableCell>
    </TableRow>
  );
}

