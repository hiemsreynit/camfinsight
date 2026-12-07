"use client";

import { useRouter } from "next/navigation";
import { shortBankDescription } from "@/lib/bank-description";
import { useState } from "react";
import { ArrowLeftIcon, CheckIcon, MoreHorizontalIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BankingLoad } from "../banking-load";
import { BankingSkeleton } from "../banking-skeleton";
import { Truncated } from "../banking-ui";
import { CategoryPicker, SuggestionLabel } from "../category-picker";
import { common, fill, flow, importFlow, m } from "../content";
import { getStatementLines, ok, patchStatementImport, postRule, type LineDto } from "../banking-service";
import { cutToCharacters, MAX_RULE_TEXT } from "../rules";
import { day, signed } from "../uncategorised-screen";
import { useBankingMutation, useBankingRead } from "../use-banking-api";
import { LineError, LinesFooter, pageOf, TabCount, Totals, useLineActions, type StepProps } from "./shared";
import { PendingButton } from "@/components/shared/pending-button";

type Tab = "review_all" | "still_to_fix" | "fixed";
const STATUS: Record<LineDto["review_status"], { tone: StatusTone; text: string }> = {
  FIXED: { tone: "success", text: importFlow.statusFixed },
  TO_CONFIRM: { tone: "info", text: importFlow.statusToConfirm },
  NEEDS_CATEGORY: { tone: "danger", text: importFlow.statusNeedsCategory },
};

function howSet(line: LineDto, saved: boolean): string | null {
  if (line.transaction_category_id === null) return null;
  if (line.category_source === "USER") return saved ? importFlow.setEditedRuleSaved : importFlow.setEdited;
  return saved ? importFlow.setRuleSaved : importFlow.setConfirmed;
}

export function ReviewStep(props: StepProps) {
  const { imp, categories, owner, readOnly } = props;
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("review_all");
  const [pageNo, setPageNo] = useState(1);
  const read = useBankingRead((env) => {
    const get = (t: Tab) => getStatementLines(env, { statement_import_id: imp.statement_import_id, tab: t }).body.data;
    const all = get("review_all");
    if (!all) return getStatementLines(env, { statement_import_id: imp.statement_import_id }) as never;
    const still = get("still_to_fix");
    const fixed = get("fixed");
    return ok({ counts: { review_all: all.total, still_to_fix: still?.total ?? 0, fixed: fixed?.total ?? 0 }, rows: (tab === "review_all" ? all : tab === "still_to_fix" ? still : fixed)?.rows ?? [], saved: env.rows.rule_saved_line_ids });
  });
  const { apply, pending, busy, failed, retry } = useLineActions({ inline: true });
  const step = useBankingMutation();
  const rule = useBankingMutation();
  const t = imp.totals;

  function saveAsRule(line: LineDto) {
    const category = line.transaction_category_id ?? line.suggested_category_id;
    if (!category) return;
    rule.call((env) => postRule(env, { financial_account_id: imp.financial_account_id, match_text: cutToCharacters(line.description.trim(), MAX_RULE_TEXT), transaction_category_id: category, is_learned: true, statement_line_id: line.statement_line_id }), {
      refresh: false,
      onOk: (result) => {
        notify({ title: result.body.message });
      },
      onError: (result) => notify({ title: result.body.message, tone: "error" }),
    });
  }

  function accept(line: LineDto) {
    if (line.match_status === "SUGGESTED") apply({ action: "SET_CATEGORY", statement_line_ids: [line.statement_line_id], transaction_category_id: line.suggested_category_id }, { quiet: true });
    else apply({ action: "ACCEPT_SUGGESTION", statement_line_ids: [line.statement_line_id] }, { quiet: true });
  }

  function proceed() {
    step.call((env) => patchStatementImport(env, imp.statement_import_id, { current_step: "RECONCILE" }), {
      onOk: () => {
        router.push(`/banking/import/${imp.statement_import_id}?step=reconcile`);
      },
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Totals
        items={[
          { key: "in_review", label: importFlow.linesInReview, value: t.in_review },
          { key: "fixed", label: importFlow.fixed, value: t.fixed },
          { key: "still_to_fix", label: importFlow.stillToFix, value: t.still_to_fix, note: t.still_to_fix > 0 ? <StatusBadge tone="warning">{importFlow.actionNeeded}</StatusBadge> : null },
          { key: "rules_saved", label: importFlow.rulesSaved, value: t.rules_saved },
        ]}
      />
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => (
          <>
            <Tabs value={tab} onValueChange={(next) => { setTab(next as Tab); setPageNo(1); }}>
              <TabsList variant="line" aria-label={importFlow.tabsLabel} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b">
                {(
                  [
                    ["review_all", importFlow.tabAllInReview],
                    ["still_to_fix", importFlow.tabStillToFix],
                    ["fixed", importFlow.tabFixed],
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
                      <TableHead>{importFlow.colCategoryReview}</TableHead>
                      <TableHead>{importFlow.colStatus}</TableHead>
                      <TableHead className="w-24" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageOf(data.rows, pageNo).rows.map((line) => {
                      const label = howSet(line, data.saved.includes(line.statement_line_id));
                      const status = STATUS[line.review_status];
                      const category = line.transaction_category_id ?? line.suggested_category_id;
                      const rowBusy = pending && busy === line.statement_line_id;
                      const lost = failed[line.statement_line_id];
                      const chosen = lost?.transaction_category_id ?? category;
                      return (
                        <TableRow key={line.statement_line_id} data-row={line.statement_line_id}>
                          <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{day(line.line_date)}</TableCell>
                          <TableCell className="max-w-72">
                            <Truncated text={shortBankDescription(line.description).text} full={line.description} className="font-medium" />
                          </TableCell>
                          <TableCell className={cn("text-right font-numeric whitespace-nowrap tabular-nums", line.amount > 0 && "text-success", line.amount < 0 && "text-destructive")}>{signed(line.amount, line.currency)}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-2">
                              <CategoryPicker categories={categories} value={chosen} suggested={line.transaction_category_id === null && !lost?.transaction_category_id} label={fill(importFlow.categoryFor, { description: line.description })} readOnly={readOnly && line.transaction_category_id !== null} disabled={rowBusy || readOnly} onChange={(id) => apply({ action: "SET_CATEGORY", statement_line_ids: [line.statement_line_id], transaction_category_id: id }, { quiet: true })} />
                              {label ? <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs">{label}</span> : <SuggestionLabel line={line} />}
                            </div>
                            {lost ? <LineError disabled={rowBusy} onRetry={() => retry(line.statement_line_id)} /> : null}
                          </TableCell>
                          <TableCell>
                            <StatusBadge tone={status.tone}>{status.text}</StatusBadge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center justify-end gap-1">
                              <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(importFlow.acceptFor, { description: line.description })} disabled={readOnly || rowBusy || line.transaction_category_id !== null || line.suggested_category_id === null} onClick={() => accept(line)}>
                                <CheckIcon aria-hidden="true" />
                              </Button>
                              {owner ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(importFlow.lineMenu, { description: line.description })} />}>
                                    <MoreHorizontalIcon aria-hidden="true" />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem className="h-10" disabled={category === null || rule.pending} onClick={() => saveAsRule(line)}>
                                      {importFlow.saveAsRule}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : null}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
              <LinesFooter page={pageOf(data.rows, pageNo).page} total={data.rows.length} onPageChange={setPageNo} />
            </div>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <Button type="button" variant="outline" className="h-10 gap-2 self-start px-4" onClick={() => router.push(`/banking/import/${imp.statement_import_id}?step=categorise`)}>
                <ArrowLeftIcon aria-hidden="true" />
                {common.back}
              </Button>
              {owner ? <p className="text-sm text-muted-foreground">{m.M43}</p> : null}
              <div className="flex flex-wrap gap-2 lg:ml-auto">
                <PendingButton compact type="button" pending={props.saving} disabled={readOnly} onClick={props.onSaveDraft} className="border bg-background text-foreground hover:bg-muted">
                  {importFlow.saveDraft}
                </PendingButton>
                <PendingButton compact type="button" pending={step.pending} onClick={proceed}>
                  {importFlow.continueRecon}
                </PendingButton>
              </div>
            </div>
          </>
        )}
      </BankingLoad>
    </div>
  );
}
