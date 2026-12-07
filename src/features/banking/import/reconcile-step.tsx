"use client";

import { useRouter } from "next/navigation";
import { shortBankDescription } from "@/lib/bank-description";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, CheckIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMoney } from "@/lib/money";
import { BankingLoad } from "../banking-load";
import { BankingSkeleton } from "../banking-skeleton";
import { Truncated } from "../banking-ui";
import { CategoryPicker } from "../category-picker";
import { common, fill, flow, importFlow, m, signOff } from "../content";
import { startReconciliationAction } from "../actions";
import { useBankingRows } from "../banking-rows-provider";
import { getStatementLines, ok, postSubmit, type LineDto } from "../banking-service";
import { daysBetween, monthLabel } from "../rules";
import { day, signed } from "../uncategorised-screen";
import { useBankingMutation, useBankingRead } from "../use-banking-api";
import { CategoryPrompt } from "./category-prompt";
import { LinkRecordDialog } from "./link-record-dialog";
import { ReturnDialog, SignOffDialog } from "./sign-off-dialogs";
import { CreateAnywayDialog } from "./create-anyway-dialog";
import { LineError, LinesFooter, MatchBadge, pageOf, TabCount, Totals, useLineActions, type StepProps } from "./shared";

type Tab = "reconcile_all" | "needs_action" | "matched" | "new";

export function ReconcileStep(props: StepProps) {
  const { imp, recon, categories, owner, readOnly, caller_id } = props;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("reconcile_all");
  const [pageNo, setPageNo] = useState(1);
  const read = useBankingRead((env) => {
    const get = (t: Tab) => getStatementLines(env, { statement_import_id: imp.statement_import_id, tab: t }).body.data;
    const all = get("reconcile_all");
    if (!all) return getStatementLines(env, { statement_import_id: imp.statement_import_id }) as never;
    // What "needs action" is made of, so a suggested match is not mistaken for a line with nothing
    const suggested = all.rows.filter((line) => line.match_status === "SUGGESTED").length;
    const unmatched = all.rows.filter((line) => line.match_status === "UNMATCHED").length;
    return ok({ rows: (tab === "reconcile_all" ? all : get(tab))?.rows ?? [], suggested, unmatched });
  });
  const { apply, pending, busy, failed, retry } = useLineActions({ inline: true });
  const complete = useBankingMutation();
  const [prompt, setPrompt] = useState<LineDto | null>(null);
  const [linking, setLinking] = useState<LineDto | null>(null);
  const [confirming, setConfirming] = useState<{ line: LineDto; category: string | null } | null>(null);
  const [signing, setSigning] = useState(false);
  const [returning, setReturning] = useState(false);
  const { refresh } = useBankingRows();
  const [start, setStart] = useState<{ state: "working" } | { state: "failed"; message: string }>({ state: "working" });
  const started = useRef<string | null>(null);
  const importId = imp.statement_import_id;
  // A statement just imported has no reconciliation yet: start it from the import's own balances, then reload the rows
  const begin = useCallback(async () => {
    setStart({ state: "working" });
    const result = await startReconciliationAction(importId);
    if (result.ok) await refresh();
    else setStart({ state: "failed", message: result.message });
  }, [importId, refresh]);
  const missing = !recon;
  useEffect(() => {
    if (!missing || started.current === importId) return;
    started.current = importId;
    void begin();
  }, [missing, importId, begin]);
  if (!recon) {
    if (start.state === "failed") {
      return (
        <div className="flex flex-col items-center gap-4 rounded-xl border bg-card p-6">
          <EmptyState title={flow.reconFailed} text={start.message} />
          <Button type="button" variant="outline" onClick={() => void begin()}>
            {flow.reconRetry}
          </Button>
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="text-sm text-muted-foreground">
          {flow.preparingRecon}
        </p>
        <BankingSkeleton cards={0} rows={6} />
      </div>
    );
  }
  const currency = imp.account_currency;
  const month = monthLabel(recon.period_month);
  const balanced = recon.difference === 0 && recon.needs_action === 0;
  const own = recon.submitted_by === caller_id;
  const edit = !readOnly;

  function submit() {
    complete.call((env) => postSubmit(env, recon!.reconciliation_id), {
      onOk: (result) => {
        notify({ title: result.body.message });
        router.push(`/banking/accounts/${recon!.account_id}`);
      },
      onError: (result) => notify({ title: result.body.message, tone: "error" }),
    });
  }

  const one = (line: LineDto) => [line.statement_line_id];
  const notAMatch = (line: LineDto) => apply({ action: "NOT_A_MATCH", statement_line_ids: one(line) }, { quiet: true });
  const unlink = (line: LineDto) => apply({ action: "UNLINK", statement_line_ids: one(line) }, { quiet: true });
  const confirm = (line: LineDto, category: string | null) => apply({ action: "CONFIRM_MATCH", statement_line_ids: [line.statement_line_id], transaction_category_id: category }, { quiet: true });

  return (
    <div className="flex flex-col gap-4">
      {recon.status === "RETURNED" ? (
        <p role="status" className="rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
          {fill(flow.returnReasonLine, { name: recon.returned_by_name ?? "", reason: recon.return_reason ?? "" })}
        </p>
      ) : null}
      <Totals
        items={[
          { key: "statement_closing", label: fill(importFlow.statementClosing, { currency }), value: formatMoney(recon.statement_closing_balance, currency, { symbol: false }) },
          { key: "book_closing", label: fill(importFlow.matchedSoFar, { currency }), value: formatMoney(recon.book_closing_balance, currency, { symbol: false }) },
          { key: "difference", label: importFlow.stillToResolve, value: formatMoney(recon.difference, currency, { symbol: false }), note: recon.difference === 0 ? <StatusBadge tone="success">{importFlow.balanced}</StatusBadge> : null },
          { key: "needs_action", label: importFlow.needsAction, value: recon.needs_action, note: recon.needs_action > 0 ? <StatusBadge tone="warning">{importFlow.review}</StatusBadge> : null },
        ]}
      />
      <p data-slot="step-counts-note" className="text-xs text-muted-foreground">{importFlow.stepCountsNote}</p>
      {recon.needs_action > 0 && read.result?.body.data ? (
        <p data-slot="needs-action-split" className="text-sm text-muted-foreground">
          {fill(importFlow.needsActionSplit, { suggested: read.result.body.data.suggested, unmatched: read.result.body.data.unmatched })}
        </p>
      ) : null}
      <Tabs value={tab} onValueChange={(next) => { setTab(next as Tab); setPageNo(1); }}>
        <TabsList variant="line" aria-label={importFlow.tabsLabel} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b">
          {(
            [
              ["reconcile_all", importFlow.tabReconAll, recon.counts.all],
              ["needs_action", importFlow.tabNeedsAction, recon.counts.needs_action],
              ["matched", importFlow.tabMatched, recon.counts.matched],
              ["new", importFlow.tabNew, recon.counts.new],
            ] as const
          ).map(([value, label, count]) => (
            <TabsTrigger key={value} value={value} className="h-10! flex-none gap-2 px-3 data-active:text-primary">
              <TabCount label={label} count={count} />
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => (
          <div className="rounded-xl border bg-card">
            {data.rows.length === 0 ? (
              <EmptyState title={flow.noLines} />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{importFlow.colDate}</TableHead>
                    <TableHead>{importFlow.colDescription}</TableHead>
                    <TableHead className="text-right">{fill(importFlow.colAmount, { currency })}</TableHead>
                    <TableHead>{importFlow.colRecord}</TableHead>
                    <TableHead>{importFlow.colMatch}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageOf(data.rows, pageNo).rows.map((line) => {
                    const rowBusy = pending && busy === line.statement_line_id;
                    const lost = failed[line.statement_line_id];
                    return (
                      <TableRow key={line.statement_line_id} data-row={line.statement_line_id}>
                        <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{day(line.line_date)}</TableCell>
                        <TableCell className="max-w-64">
                          <Truncated text={shortBankDescription(line.description).text} full={line.description} className="font-medium" />
                        </TableCell>
                        <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", line.amount > 0 && "text-success", line.amount < 0 && "text-destructive")}>{signed(line.amount, line.currency)}</TableCell>
                        <TableCell className="max-w-64">
                          <Record line={line} />
                          {edit && line.transaction_category_id === null ? (
                            <div className="mt-2">
                              <CategoryPicker
                                categories={categories}
                                value={lost?.transaction_category_id ?? null}
                                label={fill(importFlow.categoryFor, { description: line.description })}
                                disabled={rowBusy}
                                onChange={(id) => apply({ action: "SET_CATEGORY", statement_line_ids: one(line), transaction_category_id: id }, { quiet: true })}
                              />
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-2">
                            <MatchBadge status={line.match_status} />
                            {edit && line.match_status === "SUGGESTED" ? (
                              <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(importFlow.confirmMatch, { description: line.description })} disabled={rowBusy} onClick={() => (line.transaction_category_id === null ? setPrompt(line) : confirm(line, null))}>
                                <CheckIcon aria-hidden="true" />
                              </Button>
                            ) : null}
                            {edit && line.match_status === "SUGGESTED" ? (
                              <Button type="button" variant="outline" className="h-10 px-3" aria-label={fill(importFlow.notAMatchFor, { description: line.description })} disabled={rowBusy} onClick={() => notAMatch(line)}>
                                {importFlow.notAMatch}
                              </Button>
                            ) : null}
                            {edit && line.match_status === "MATCHED" ? (
                              <Button type="button" variant="outline" className="h-10 px-3" aria-label={fill(importFlow.unlinkFor, { description: line.description })} disabled={rowBusy} onClick={() => unlink(line)}>
                                {importFlow.unlink}
                              </Button>
                            ) : null}
                            {edit && (line.match_status === "UNMATCHED" || (line.match_status === "NEW" && line.record_pending)) ? (
                              <Button type="button" variant="outline" className="h-10 px-3" aria-label={fill(importFlow.linkRecordFor, { description: line.description })} disabled={rowBusy} onClick={() => setLinking(line)}>
                                {importFlow.linkRecord}
                              </Button>
                            ) : null}
                          </div>
                          {lost ? <LineError disabled={rowBusy} onRetry={() => retry(line.statement_line_id)} /> : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
            <LinesFooter page={pageOf(data.rows, pageNo).page} total={data.rows.length} onPageChange={setPageNo} />
          </div>
        )}
      </BankingLoad>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <Button type="button" variant="outline" className="h-10 gap-2 self-start px-4" onClick={() => router.push(`/banking/import/${imp.statement_import_id}?step=review`)}>
          <ArrowLeftIcon aria-hidden="true" />
          {common.back}
        </Button>
        <div className="flex flex-col gap-1 text-sm text-muted-foreground">
          {edit ? <p>{owner ? fill(m.M18, { month, account: recon.account_name }) : fill(m.M31, { month })}</p> : null}
          {edit && !balanced ? <p>{m.M54}</p> : null}
          {recon.status === "SUBMITTED" && !owner ? <p>{signOff.noActions}</p> : null}
          {recon.status === "SIGNED_OFF" ? <p>{importFlow.readOnly}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          {edit ? (
            <>
              <PendingButton compact type="button" pending={props.saving} onClick={props.onSaveDraft} className="border bg-background text-foreground hover:bg-muted">
                {importFlow.saveDraft}
              </PendingButton>
              <PendingButton compact type="button" pending={complete.pending} disabled={!balanced} onClick={submit}>
                {importFlow.complete}
              </PendingButton>
            </>
          ) : null}
          {recon.status === "SUBMITTED" && owner ? (
            <>
              {own ? null : (
                <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setReturning(true)}>
                  {importFlow.return}
                </Button>
              )}
              <Button type="button" className="h-10 px-4" onClick={() => setSigning(true)}>
                {importFlow.signOff}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      <CategoryPrompt open={prompt !== null} onCancel={() => setPrompt(null)} categories={categories} pending={pending} onChoose={(category) => prompt && (confirm(prompt, category), setPrompt(null))} />
      <LinkRecordDialog
        line={linking}
        account_id={recon.account_id}
        currency={currency}
        categories={categories}
        pending={pending}
        onClose={() => setLinking(null)}
        onLink={(record, category) => linking && (apply({ action: "LINK", statement_line_ids: [linking.statement_line_id], transaction_category_id: category, matched_record_type: record.matched_record_type, matched_record_id: record.matched_record_id }, { quiet: true }), setLinking(null))}
        onCreate={(category) => {
          if (!linking) return;
          if (linking.unlinked_record_id !== null) setConfirming({ line: linking, category });
          else apply({ action: "CREATE", statement_line_ids: [linking.statement_line_id], transaction_category_id: category }, { quiet: true });
          setLinking(null);
        }}
      />
      <CreateAnywayDialog
        open={confirming !== null}
        pending={pending}
        onCancel={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming) apply({ action: "CREATE", statement_line_ids: [confirming.line.statement_line_id], transaction_category_id: confirming.category }, { quiet: true });
          setConfirming(null);
        }}
      />
      <SignOffDialog recon={recon} open={signing} onClose={() => setSigning(false)} />
      <ReturnDialog recon={recon} open={returning} onClose={() => setReturning(false)} />
    </div>
  );
}

/** A matched record's category and reference as one text, from its `content.ts` templates (no join of values) */
function recordLine(category: string | null, reference: string | null): string {
  if (category && reference) return fill(importFlow.recordLine, { category, reference });
  if (category) return fill(importFlow.recordCategoryOnly, { category });
  if (reference) return fill(importFlow.recordReferenceOnly, { reference });
  return "";
}

function Record({ line }: { line: LineDto }) {
  if (line.match_status === "UNMATCHED") {
    return (
      <>
        <span className="block text-sm font-medium">{importFlow.noMatchingRecord}</span>
        <span className="block truncate text-xs text-muted-foreground">{importFlow.linkOrCreate}</span>
      </>
    );
  }
  const record = line.matched_record;
  if (record) {
    const sub =
      line.match_status === "SUGGESTED"
        ? (() => {
            const days = daysBetween(line.line_date, record.date);
            return days === 0 ? flow.daysApartSame : days === 1 ? flow.daysApartOne : fill(flow.daysApart, { days });
          })()
        : recordLine(record.category_name ?? line.category_name, record.reference_number);
    return (
      <>
        <span className="flex items-center gap-2 text-sm font-medium">
          <span className="truncate" title={record.label}>
            {record.label}
          </span>
        </span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </>
    );
  }
  const name = line.category_name ?? line.suggested_category_name ?? common.noFigure;
  return (
    <>
      <span className="block truncate text-sm font-medium">{name}</span>
      <span className="block truncate text-xs text-muted-foreground">{line.record_pending ? flow.newTransactionNote : flow.postedNote}</span>
    </>
  );
}

