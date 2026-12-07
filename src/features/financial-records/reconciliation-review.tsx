"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckIcon, ChevronDownIcon, DownloadIcon, FilePlusIcon, FileTextIcon, LinkIcon, MessageSquareIcon, RotateCcwIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { Money } from "@/components/shared/money";
import { StatusBadge } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import type { StatementLine } from "@/lib/types/reconciliations";
import { canPrepare } from "./rules";
import { fixAndResubmit } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useView } from "@/lib/use-view";
import { effectOn } from "@/lib/finance-figures";
import { businessUserName } from "@/lib/business-rows";
import { formatDateTime, formatDay, formatMonth } from "@/lib/format";
import { formatMoney, toUsd } from "@/lib/money";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { fill, labels, reconciliationPage, review, statusLabels, workspace } from "./content";
import { printPage } from "./export";
import { ReturnedNote } from "./returned-note";
import { HistoryCard, type HistoryEntry } from "./history-card";
import { InfoBanner } from "./info-banner";
import { SignedMoney } from "./line-table";
import { AcceptDialog, CorrectionDialog } from "./discrepancy-dialogs";
import { SignOffDialog } from "./sign-off-dialog";
import { ReopenDialog } from "./reopen-dialog";
import { ReturnDialog } from "./return-dialog";
import { MatchDialog } from "./match-dialog";
import { PageHeader } from "./page-header";
import { PendingButton } from "@/components/shared/pending-button";
import { toneOf } from "./rules";
import type { ReconciliationDetail } from "./financial-service";
import { Stepper, type Step } from "./stepper";
import { useViewer } from "./use-viewer";

const historyTitle = (type: string, detail: string | null | undefined): string | null => {
  const titles = review.history_events as Record<string, string>;
  const title = titles[type];
  if (!title) return null;
  return title.includes("{detail}") ? fill(title, { detail: detail ?? "" }) : title;
};

export function ReconciliationReview({ detail }: { detail: ReconciliationDetail }) {
  const root = useFocusOnArrival();
  const viewer = useViewer(null);
  const { rows } = useFinanceRows();
  const { rows: sharedRows } = useBusinessRows();
  const rate = sharedRows.business.exchange_rate;
  const { reconciliation: rec, account, totals, chip } = detail;
  const currency = account.currency;
  const period = formatMonth(rec.period_month);
  const owner = businessUserName(sharedRows, sharedRows.owner.user_id);
  const preparer = businessUserName(sharedRows, rec.prepared_by);
  const ownerView = viewer.canSignOff;
  const own = rec.prepared_by === sharedRows.owner.user_id;
  const branch = account.is_business_wide ? labels.businessWide : (viewer.branches.find((row) => row.branch_id === account.branch_id)?.branch_name ?? "");
  const category = (id: string) => rows.categories.find((row) => row.category_id === id)?.category_name ?? labels.dash;
  const events = detail.events;
  const call = useFinanceCall();
  const view = useView();
  const fixer = canPrepare(viewer.user, account);
  const fix = (tab: string | null) =>
    call.run("fix", (current, caller) => fixAndResubmit(current, caller, rec.reconciliation_id), { onOk: () => view.set({ tab }) });
  const unmatched = detail.lines.filter((item) => item.line.match_status === "UNMATCHED");
  const [onlyToCheck, setOnlyToCheck] = useState(false);
  const [dialog, setDialog] = useTransientDialog<{ kind: "rematch" | "correct" | "accept"; line: StatementLine } | { kind: "sign-off" | "return" | "reopen" } | null>(null);
  const discrepancies = detail.lines.filter((item) => item.line.match_status === "DISCREPANCY");
  const settling = ownerView && rec.status === "SUBMITTED";
  const returnedEvent = events.find((event) => event.event_type === "RETURNED" || event.event_type === "REOPENED");

  const steps: Step[] = [
    { label: review.steps.prepared, detail: preparer, state: "done" },
    { label: review.steps.submitted, detail: rec.submitted_at ? formatDateTime(rec.submitted_at) : undefined, state: "done" },
    rec.status === "SIGNED_OFF"
      ? { label: review.steps.signOff, detail: fill(review.signedOffAt, { name: businessUserName(sharedRows, rec.signed_off_by), time: formatDateTime(rec.signed_off_at ?? "") }), state: "done" }
      : rec.status === "RETURNED"
        ? { label: review.steps.returned, detail: returnedEvent ? fill(review.signedOffAt, { name: businessUserName(sharedRows, returnedEvent.actor_id), time: formatDateTime(returnedEvent.created_at) }) : undefined, state: "current" }
        : { label: review.steps.signOff, detail: ownerView ? statusWords.waitingForYou : fill(statusWords.waitingFor, { owner }), state: "current" },
  ];

  const toCheck = detail.lines.filter(({ line }) => line.match_status !== "MATCHED");
  const shownLines = onlyToCheck ? toCheck : detail.lines;
  const lineRecord = ({ line, record }: ReconciliationDetail["lines"][number]) => {
    if (record) return fill(review.matchedTo, { record: record.reference_number ?? record.description ?? "" });
    return line.match_status === "MATCHED" || line.match_status === "ACCEPTED" ? review.resolution.matched : review.notMatched;
  };
  const items = detail.lines.filter(({ line }) => line.resolved_by === "USER" || line.match_status === "EXCLUDED");
  const lineNote = ({ line, record }: ReconciliationDetail["lines"][number]) => {
    if (line.match_status === "EXCLUDED") return line.exclude_reason ?? "";
    if (line.match_status === "ACCEPTED") return line.accept_note ?? "";
    if (line.match_status === "DISCREPANCY") return fill(review.resolution.flagged, { name: businessUserName(sharedRows, line.flagged_by ?? rec.prepared_by), bank: formatMoney(line.amount, currency), record: record ? formatMoney(effectOn(record, currency), currency) : labels.dash });
    if (line.created_transaction) return review.resolution.created;
    return record ? fill(review.resolution.manual, { record: record.reference_number ?? record.description ?? "" }) : "";
  };
  const resolution = ({ line, record }: ReconciliationDetail["lines"][number]) => {
    if (line.match_status === "EXCLUDED") return review.resolution.excluded;
    if (line.match_status === "ACCEPTED") return review.resolution.accepted;
    if (line.match_status === "DISCREPANCY") return review.resolution.discrepancy;
    return record ? fill(review.resolution.matchedIn, { category: category(record.category_id) }) : review.resolution.matched;
  };

  const history: HistoryEntry[] = events.flatMap((event) => {
    const title = historyTitle(event.event_type, event.detail);
    if (!title) return [];
    const note = event.event_type === "RETURNED" || event.event_type === "REOPENED" || event.event_type === "LINE_ACCEPTED" ? event.detail : null;
    return [{ id: event.record_event_id, title, by: event.actor_id ? businessUserName(sharedRows, event.actor_id) : null, at: event.created_at, detail: note }];
  });

  const earlier = detail.earlier_open;
  const earlierPeriod = earlier ? formatMonth(earlier.period_month) : "";

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        crumbs={[{ label: labels.financialRecords }, { label: reconciliationPage.heading, href: "/financial-records/reconciliation" }, { label: `${account.account_name} · ${period}` }]}
        title={`${account.account_name} · ${period}`}
        badge={<StatusBadge tone={toneOf(rec.status)}>{statusLabels[rec.status]}</StatusBadge>}
        subtitle={rec.submitted_at ? fill(review.subtitle, { name: preparer, time: formatDateTime(rec.submitted_at), branch }) : fill(review.subtitleDraft, { name: preparer, branch })}
        actions={
          <>
            {rec.status === "SIGNED_OFF" || rec.status === "RETURNED" ? (
              <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={printPage}>
                <DownloadIcon aria-hidden="true" />
                {review.export}
              </Button>
            ) : null}
            <Link href="/financial-records/reconciliation" className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 px-4")}>
              {review.backToReconciliation}
            </Link>
            {ownerView && rec.status === "SIGNED_OFF" ? (
              <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={() => setDialog({ kind: "reopen" })}>
                <RotateCcwIcon aria-hidden="true" />
                {review.reopen}
              </Button>
            ) : null}
            {ownerView && rec.status === "SUBMITTED" && !own ? (
              <>
                <Button type="button" variant="outline" className="h-10 gap-2 px-4" onClick={() => setDialog({ kind: "return" })}>
                  <RotateCcwIcon aria-hidden="true" />
                  {review.returnForChanges}
                </Button>
                <Button type="button" className="h-10 gap-2 px-4" disabled={discrepancies.length > 0} onClick={() => setDialog({ kind: "sign-off" })}>
                  <CheckIcon aria-hidden="true" />
                  {review.signOff}
                </Button>
              </>
            ) : null}
            {ownerView && rec.status === "SUBMITTED" && own ? (
              <Button type="button" className="h-10 gap-2 px-4" disabled={discrepancies.length > 0} onClick={() => setDialog({ kind: "sign-off" })}>
                {review.reviewAndSignOff}
              </Button>
            ) : null}
          </>
        }
      />
      <Stepper label={review.stepsLabel} steps={steps} />
      {settling && discrepancies.length > 0 ? (
        <Alert variant="destructive" data-tone="error" data-slot="discrepancy-banner" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{fill(discrepancies.length === 1 ? review.discrepancyBanner.title : review.discrepancyBannerMany.title, { n: discrepancies.length })}</AlertTitle>
          <AlertDescription>{fill(discrepancies.length === 1 ? review.discrepancyBanner.text : review.discrepancyBannerMany.text, { line: discrepancies[0].line.description, name: preparer })}</AlertDescription>
        </Alert>
      ) : null}

      {rec.status === "SUBMITTED" && rec.prepared_by === viewer.user?.user_id ? (
        <InfoBanner tone="success" title={(ownerView ? workspace.submittedOwner : workspace.submittedManager).title}>
          {fill((ownerView ? workspace.submittedOwner : workspace.submittedManager).text, { owner })}
        </InfoBanner>
      ) : null}
      {rec.status === "RETURNED" ? (
        <>
          <ReturnedNote rec={rec} events={events} />
          {fixer ? (
            <section data-slot="unmatched-lines" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold">{workspace.returnedBanner.unmatched}</h2>
                  <p className="text-sm text-muted-foreground">{workspace.returnedBanner.fix}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="h-10 px-4" disabled={call.isPending("fix")} onClick={() => fix("unmatched")}>
                    {workspace.returnedBanner.openUnmatched}
                  </Button>
                  <PendingButton type="button" compact pending={call.isPending("fix")} onClick={() => fix(null)}>
                    {reconciliationPage.fixAndResubmit}
                  </PendingButton>
                </div>
              </div>
              <ul className="flex flex-col divide-y">
                {unmatched.map((item) => (
                  <li key={item.line.statement_line_id} data-row={item.line.statement_line_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span className="flex min-w-0 flex-col wrap-anywhere">
                      <span data-slot="line-name" className="font-medium">{item.line.description}</span>
                      <span className="text-xs text-muted-foreground">{formatDay(item.line.line_date)}</span>
                    </span>
                    <SignedMoney amount={item.line.amount} currency={currency} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}
      {rec.status === "SIGNED_OFF" && ownerView ? (
        <InfoBanner tone="success" title={fill(review.signedOff.title, { period })}>
          {own ? fill(review.signedOffOwn, { month: period.split(" ")[0] }) : fill(review.signedOff.text, { month: period.split(" ")[0], name: preparer })}
        </InfoBanner>
      ) : null}
      {rec.status === "SIGNED_OFF" && !ownerView ? (
        <InfoBanner tone="success" title={fill(review.signedOffBy.title, { owner })}>
          {fill(review.signedOffBy.text, { period, account: account.account_name })}
        </InfoBanner>
      ) : null}
      {ownerView && earlier ? (
        <div role="alert" data-slot="earlier-open" className="flex flex-col gap-0.5 rounded-lg border border-chart-3/40 bg-chart-3/10 p-3 text-sm">
          <p className="font-medium">{fill(review.earlierOpen.title, { period: earlierPeriod, status: statusLabels[earlier.status] })}</p>
          <p>
            {fill(review.earlierOpen.text, { current: formatMonth(rec.period_month).split(" ")[0], period: earlierPeriod.split(" ")[0] })}
            {earlier.status === "RETURNED" && earlier.returned_to ? ` ${fill(review.earlierOpen.returned, { name: businessUserName(sharedRows, earlier.returned_to), date: earlier.returned_at ? formatDay(earlier.returned_at.slice(0, 10)) : "", amount: formatMoney(earlier.unexplained, currency) })}` : ""}
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { key: "statement", label: workspace.statementBalance, amount: totals.statement_balance },
          { key: "camfinsight", label: workspace.camfinsightBalance, amount: totals.camfinsight_balance },
        ].map((stat) => (
          <div key={stat.key} data-stat={stat.key} className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
            <span className="text-sm text-muted-foreground">{stat.label}</span>
            <Money amount={stat.amount} currency={currency} className="text-xl font-semibold wrap-anywhere" />
            {currency === "KHR" && stat.amount !== null && rate !== null ? <span className="font-numeric text-sm tabular-nums text-muted-foreground">{fill(workspace.approxUsd, { amount: formatMoney(toUsd(stat.amount, "KHR", rate), "USD") })}</span> : null}
          </div>
        ))}
        <div data-stat="difference" className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{workspace.difference}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Money amount={totals.difference} currency={currency} className={cn("text-xl font-semibold wrap-anywhere", totals.difference !== 0 && "text-chart-3")} />
            <StatusBadge tone={chip === "TO_EXPLAIN" ? "warning" : chip === "UNAVAILABLE" ? "neutral" : "success"}>{workspace.chips[chip]}</StatusBadge>
          </div>
        </div>
        {totals.opening_gap !== null && totals.opening_gap !== 0 ? (
          <p data-slot="opening-gap" className="col-span-full rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
            {fill(workspace.openingGap, { amount: formatMoney(Math.abs(totals.opening_gap), currency) })}
          </p>
        ) : null}
        <div data-stat="matched" className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{review.lines}</span>
          <span className="font-numeric text-xl font-semibold tabular-nums">{fill(review.stats.of, { matched: totals.lines_matched, total: totals.lines_total })}</span>
          {totals.counts.excluded > 0 ? <span className="text-sm text-muted-foreground">{fill(review.stats.excluded, { n: totals.counts.excluded })}</span> : null}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[2fr_1fr] xl:items-start">
        <section data-slot="items-to-look-at" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5">
          <div>
            <h2 className="text-base font-semibold">{review.itemsToLookAt}</h2>
            <p className="text-sm text-muted-foreground">{review.itemsSub}</p>
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{review.resolution.noItems}</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {items.map((item) => (
                <li key={item.line.statement_line_id} data-row={item.line.statement_line_id} data-status={item.line.match_status} className="grid gap-1 py-3 text-sm sm:grid-cols-[6rem_1fr_9rem_12rem] sm:items-start sm:gap-3">
                  <span className="text-muted-foreground">{formatDay(item.line.line_date)}</span>
                  <span className="flex min-w-0 flex-col wrap-anywhere">
                    <span data-slot="line-name" className="font-medium">{item.line.description}</span>
                    <span className="text-xs text-muted-foreground">{lineNote(item)}</span>
                  </span>
                  <SignedMoney amount={item.line.amount} currency={currency} className="sm:text-right" />
                  {settling && item.line.match_status === "DISCREPANCY" ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="outline" data-slot="resolution" className="h-10 w-fit gap-2 px-3" aria-label={fill(review.discrepancyMenu, { line: item.line.description })} />}>
                        {resolution(item)}
                        <ChevronDownIcon aria-hidden="true" className="size-4" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-48">
                        <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "rematch", line: item.line })}>
                          <LinkIcon aria-hidden="true" />
                          {review.rematch.action}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "correct", line: item.line })}>
                          <FilePlusIcon aria-hidden="true" />
                          {review.correction.action}
                        </DropdownMenuItem>
                        <DropdownMenuItem className="h-10" onClick={() => setDialog({ kind: "accept", line: item.line })}>
                          <MessageSquareIcon aria-hidden="true" />
                          {review.accept.action}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <span data-slot="resolution" className="wrap-anywhere">{resolution(item)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="flex min-w-0 flex-col gap-4">
          <section data-slot="attachments" className="flex flex-col gap-3 rounded-xl border bg-card p-5">
            <div>
              <h2 className="text-base font-semibold">{review.attachments}</h2>
              <p className="text-sm text-muted-foreground">{review.attachmentsHelp}</p>
            </div>
            {detail.document ? (
              <div className="flex items-center gap-3 wrap-anywhere">
                <FileTextIcon aria-hidden="true" className="size-8 shrink-0 text-primary" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-sm font-medium">{detail.document.file_name}</span>
                  <span className="text-xs text-muted-foreground">{fill(review.attachmentSub, { n: detail.lines.length, date: formatDay((events.find((event) => event.event_type === "STATEMENT_IMPORTED")?.created_at ?? detail.document.created_at).slice(0, 10)) })}</span>
                </span>
              </div>
            ) : (
              <StatementFileLink importId={rec.statement_import_id ?? null} />
            )}
          </section>
          <HistoryCard title={review.history} help={review.historyHelp} empty={review.historyEmpty} entries={history} />
        </aside>
      </div>
      <section data-slot="all-lines" className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{review.allLines}</h2>
            <p className="text-sm text-muted-foreground">{review.allLinesSub}</p>
          </div>
          {toCheck.length > 0 ? (
            <Button type="button" variant="outline" className="h-10 px-4" aria-pressed={onlyToCheck} onClick={() => setOnlyToCheck((value) => !value)}>
              {onlyToCheck ? fill(review.showAllLines, { n: detail.lines.length }) : `${review.onlyToCheck} (${toCheck.length})`}
            </Button>
          ) : null}
        </div>
        {shownLines.length === 0 ? (
          <p className="text-sm text-muted-foreground">{review.nothingToCheck}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {shownLines.map((item) => (
              <li key={item.line.statement_line_id} data-row={item.line.statement_line_id} data-status={item.line.match_status} className="grid gap-1 py-3 text-sm sm:grid-cols-[6rem_1fr_9rem_9rem] sm:items-center sm:gap-3">
                <span className="text-muted-foreground">{formatDay(item.line.line_date)}</span>
                <span className="flex min-w-0 flex-col wrap-anywhere">
                  <span data-slot="line-name" className="font-medium">{item.line.description}</span>
                  <span className="text-xs text-muted-foreground">{lineRecord(item)}</span>
                </span>
                <SignedMoney amount={item.line.amount} currency={currency} className="sm:text-right" />
                <StatusBadge tone={item.line.match_status === "MATCHED" || item.line.match_status === "ACCEPTED" ? "success" : item.line.match_status === "EXCLUDED" ? "neutral" : "warning"}>{workspace.lineStatus[item.line.match_status]}</StatusBadge>
              </li>
            ))}
          </ul>
        )}
      </section>
      {dialog?.kind === "sign-off" ? <SignOffDialog detail={detail} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "return" ? <ReturnDialog detail={detail} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "reopen" ? <ReopenDialog detail={detail} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "rematch" ? <MatchDialog mode="rematch" reconciliation_id={rec.reconciliation_id} line={dialog.line} account={account} current={dialog.line.suggested_transaction_id ?? dialog.line.transaction_id} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "correct" ? <CorrectionDialog reconciliation_id={rec.reconciliation_id} line={dialog.line} account={account} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "accept" ? <AcceptDialog reconciliation_id={rec.reconciliation_id} line={dialog.line} account={account} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

const statusWords = { waitingForYou: review.waitingForYou, waitingFor: review.waitingFor };

/** The statement file kept with the month's import: its name and a download link, or why there is none */
function StatementFileLink({ importId }: { importId: string | null }) {
  const [state, setState] = useState<"loading" | "none" | { file_name: string; url: string }>(importId ? "loading" : "none");
  useEffect(() => {
    if (!importId) return;
    let current = true;
    fetch(`/api/statement-file/${encodeURIComponent(importId)}`, { cache: "no-store" })
      .then(async (response) => (response.ok ? ((await response.json()) as { file_name: string; url: string }) : null))
      .catch(() => null)
      .then((file) => {
        if (current) setState(file && file.url ? file : "none");
      });
    return () => {
      current = false;
    };
  }, [importId]);
  if (state === "loading") return <p className="text-sm text-muted-foreground">{review.attachmentLoading}</p>;
  if (state === "none") return <p data-slot="attachments-empty" className="text-sm text-muted-foreground">{review.attachmentsEmpty}</p>;
  return (
    <div data-slot="statement-file" className="flex items-center gap-3 wrap-anywhere">
      <FileTextIcon aria-hidden="true" className="size-8 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{state.file_name}</span>
        <a href={state.url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline underline-offset-2">
          {review.attachmentDownload}
        </a>
      </span>
    </div>
  );
}
