"use client";

import { useState } from "react";
import { SaveIcon, SendIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFooter } from "@/components/shared/list-footer";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateRange, formatDayMonth, formatMonth, lastDayOf } from "@/lib/format";
import { effectOn } from "@/lib/finance-figures";
import { businessUserName } from "@/lib/business-rows";
import { formatMoney, toUsd } from "@/lib/money";
import { paginate } from "@/lib/page-size";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { fill, importPage, labels, reconciliationPage, statusLabels, workspace } from "./content";
import { useLineActions } from "./line-actions";
import { LINE_TABS, LineTable, lineTabOf, linesInTab, type LineTab } from "./line-table";
import { suggestionFor } from "./line-suggestions";
import { PageHeader } from "./page-header";
import { ReturnedNote } from "./returned-note";
import { toneOf } from "./rules";
import { saveReconciliationDraft, submitReconciliation, type ReconciliationDetail } from "./financial-service";
import { SubmitDialog } from "./submit-dialog";
import { importSteps, Stepper } from "./stepper";
import { useFinanceCall } from "./use-finance-call";

const crumbs = (account: string, period: string) => [{ label: labels.financialRecords }, { label: reconciliationPage.heading, href: "/financial-records/reconciliation" }, { label: `${account} · ${period}` }];

function Balance({ label, amount, currency, stat, rate }: { label: string; amount: number | null; currency: "USD" | "KHR"; stat: string; rate: number | null }) {
  return (
    <div data-stat={stat} className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <Money amount={amount} currency={currency} className="text-xl font-semibold wrap-anywhere" />
      {currency === "KHR" && rate !== null && amount !== null ? <span className="font-numeric text-sm tabular-nums text-muted-foreground">{fill(workspace.approxUsd, { amount: formatMoney(toUsd(amount, "KHR", rate), "USD") })}</span> : null}
    </div>
  );
}

/** A bank line's description is the bank's whole sentence (reference numbers, remarks); a sentence about it needs the first part */
const shortLine = (description: string, max = 44) => {
  const head = description.split(/\s+ON\s+/i)[0].trim();
  const cut = head.length > max ? `${head.slice(0, max).replace(/\s+\S*$/, "")}…` : head;
  return cut || description.slice(0, max);
};

export function Workspace({ detail, editable }: { detail: ReconciliationDetail; editable: boolean }) {
  const root = useFocusOnArrival();
  const view = useView();
  const { rows } = useFinanceRows();
  const { rows: shared } = useBusinessRows();
  const rate = shared.business?.exchange_rate > 0 ? shared.business.exchange_rate : null;
  const call = useFinanceCall();
  const lineActions = useLineActions(detail);
  const [submitting, setSubmitting] = useTransientDialog(false);
  const signature = detail.lines.map((item) => `${item.line.statement_line_id}:${item.line.match_status}:${item.line.transaction_id ?? ""}`).join("|");
  const [blocked, setBlocked] = useState<{ signature: string; n: number } | null>(null);
  const { reconciliation: rec, account, totals, chip } = detail;
  const currency = account.currency;
  const period = formatMonth(rec.period_month);
  const tab: LineTab = lineTabOf(view.params.get("tab"));
  const inTab = linesInTab(detail.lines, tab);
  const paged = paginate(inTab, view.params.get("page"), view.params.get("page_size"));
  const categoryName = (id: string) => rows.categories.find((category) => category.category_id === id)?.category_name ?? labels.dash;
  const counts: Record<LineTab, number> = { todo: totals.counts.to_do, suggested: totals.counts.suggested, unmatched: totals.counts.unmatched, matched: totals.counts.matched, discrepancy: totals.counts.discrepancy, excluded: totals.counts.excluded };
  const tabLabels: Record<LineTab, string> = { todo: workspace.tabToDo, suggested: workspace.tabSuggested, unmatched: workspace.tabUnmatched, matched: workspace.tabMatched, discrepancy: workspace.tabDiscrepancy, excluded: workspace.tabExcluded };
  const pending = call.isPending("save");
  const refused = blocked !== null && blocked.signature === signature;
  const submit = () => {
    if (totals.counts.to_do === 0) {
      setSubmitting(true);
      return;
    }
    call.run("submit-check", (current, caller) => submitReconciliation(current, caller, rec.reconciliation_id), {
      onError: (answer) => {
        if (answer.code === "LINES_UNRESOLVED") {
          setBlocked({ signature, n: totals.counts.to_do });
          return true;
        }
      },
    });
  };
  const percent = totals.lines_total === 0 ? 0 : Math.round((totals.lines_matched / totals.lines_total) * 100);

  const recorded = (line: ReconciliationDetail["lines"][number]["line"]) => rows.transactions.some((t) => t.financial_account_id === account.financial_account_id && t.transaction_date === line.line_date && Math.abs(effectOn(t, currency)) === Math.abs(line.amount));
  const standing = detail.lines.filter((item) => item.line.match_status === "UNMATCHED" && !item.record && !recorded(item.line));
  const missing = standing.find((item) => Math.abs(item.line.amount) === totals.difference) ?? standing[0];
  const created = [...detail.lines].reverse().find((item) => item.line.created_transaction && item.record);
  const suggested = missing ? suggestionFor(rows, missing.line).category_id : null;
  const zero = formatMoney(0, currency);
  const ai =
    totals.difference !== 0 && missing
      ? { title: workspace.aiPanel.title, text: fill(workspace.aiPanel.text, { amount: formatMoney(Math.abs(missing.line.amount), currency), line: shortLine(missing.line.description), date: formatDayMonth(`${missing.line.line_date}T12:00:00+07:00`), category: categoryName(suggested ?? "") || "Uncategorised", zero }) }
      : totals.difference === 0 && created?.record
        ? { title: workspace.aiPanel.balanced, text: fill(workspace.aiPanel.balancedText, { amount: formatMoney(Math.abs(created.line.amount), currency), line: shortLine(created.line.description), category: categoryName(created.record.category_id) }) }
        : null;
  const ownerName = businessUserName(shared, shared.owner.user_id);
  const who = account.is_business_wide ? workspace.whoSignsOwner : { title: workspace.whoSignsManager.title, text: fill(workspace.whoSignsManager.text, { zero, owner: ownerName }) };

  const save = () =>
    call.run("save", (current, caller) => saveReconciliationDraft(current, caller, rec.reconciliation_id), {
      onOk: (answer) => notify({ title: workspace.draftSaved.title, text: fill(workspace.draftSaved.text, { account: account.account_name, period, n: answer.data?.to_do ?? 0 }) }),
    });

  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        crumbs={crumbs(account.account_name, period)}
        title={fill(workspace.heading, { account: account.account_name })}
        badge={<StatusBadge tone={toneOf(rec.status)}>{statusLabels[rec.status]}</StatusBadge>}
        subtitle={fill(workspace.subtitle, { file: detail.document?.file_name ?? labels.dash, range: formatDateRange(`${rec.period_month.slice(0, 7)}-01T12:00:00+07:00`, `${lastDayOf(rec.period_month.slice(0, 7))}T12:00:00+07:00`), n: detail.lines.length })}
        actions={
          editable ? (
            <>
              <PendingButton type="button" variant="outline" compact pending={pending} disabled={!detail.unsaved} onClick={save}>
                <SaveIcon aria-hidden="true" />
                {workspace.saveDraft}
              </PendingButton>
              <PendingButton type="button" compact pending={call.isPending("submit-check")} disabled={refused} onClick={submit}>
                <SendIcon aria-hidden="true" />
                {workspace.submitButton}
              </PendingButton>
            </>
          ) : null
        }
      />
      {editable && refused && blocked ? (
        <Alert variant="destructive" data-tone="error" data-slot="lines-unresolved" tabIndex={-1} className="border-destructive/40 bg-destructive/5 outline-none">
          <AlertTitle>{fill(blocked.n === 1 ? workspace.linesUnresolved.titleOne : workspace.linesUnresolved.title, { n: blocked.n })}</AlertTitle>
          <AlertDescription>{workspace.linesUnresolved.text}</AlertDescription>
        </Alert>
      ) : null}
      {rec.status === "DRAFT" ? <ReturnedNote rec={rec} events={detail.events} /> : null}
      <Stepper label={workspace.stepsLabel} steps={importSteps(importPage.steps, 4)} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Balance stat="statement" label={workspace.statementBalance} amount={totals.statement_balance} currency={currency} rate={rate} />
        <Balance stat="camfinsight" label={workspace.camfinsightBalance} amount={totals.camfinsight_balance} currency={currency} rate={rate} />
        <div data-stat="difference" className="flex min-w-0 flex-col gap-1 rounded-xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{workspace.difference}</span>
          <div className="flex flex-wrap items-center gap-2">
            <Money amount={totals.difference} currency={currency} className={cn("text-xl font-semibold wrap-anywhere", totals.difference !== 0 && "text-chart-3")} />
            <StatusBadge tone={chip === "TO_EXPLAIN" ? "warning" : chip === "UNAVAILABLE" ? "neutral" : "success"}>{workspace.chips[chip]}</StatusBadge>
          </div>
          {currency === "KHR" && rate !== null && totals.difference !== null ? <span className="font-numeric text-sm tabular-nums text-muted-foreground">{fill(workspace.approxUsd, { amount: formatMoney(toUsd(totals.difference, "KHR", rate), "USD") })}</span> : null}
        </div>
        <div data-stat="matched" className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4">
          <span className="text-sm text-muted-foreground">{workspace.linesMatched}</span>
          <span className="font-numeric text-xl font-semibold tabular-nums">{fill(reconciliationPage.matchedOf, { matched: totals.lines_matched, total: totals.lines_total })}</span>
          <div role="progressbar" aria-label={workspace.progress} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
          </div>
        </div>
      </div>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:items-start">
        <section className="min-w-0 rounded-xl border bg-card">
          <Tabs value={tab} onValueChange={(next) => view.set({ tab: next === "todo" ? null : String(next), page: null })}>
            <TabsList variant="line" aria-label={workspace.tabsLabel} className="h-10! w-full justify-start gap-2 overflow-x-auto border-b px-4">
              {LINE_TABS.map((key) => (
                <TabsTrigger key={key} value={key} className="h-10! flex-none px-3 data-active:text-primary">
                  {tabLabels[key]} <span className="font-numeric tabular-nums text-muted-foreground">{counts[key]}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value={tab}>
              {inTab.length === 0 ? (
                <EmptyState title={editable && tab === "todo" && detail.lines.length > 0 ? workspace.confirmed.last : workspace.emptyTab.title} text={editable && tab === "todo" && detail.lines.length > 0 ? "" : workspace.emptyTab.text} />
              ) : (
                <>
                  <LineTable views={paged.rows} currency={currency} categoryName={categoryName} actions={editable ? lineActions.actions : undefined} />
                  <ListFooter page={{ total: paged.total, page: paged.page, page_size: paged.page_size }} showing={tab === "todo" ? workspace.showingToDo : workspace.showing} labels={{ pagination: labels.pagination, previous: labels.previousPage, next: labels.nextPage }} onPageChange={view.setPage} />
                </>
              )}
            </TabsContent>
          </Tabs>
        </section>
        <aside className="flex min-w-0 flex-col gap-4">
          {ai ? (
            <section data-slot="ai-panel" className="flex flex-col gap-2 rounded-xl border bg-card p-4">
              <h2 className="text-sm font-semibold">{ai.title}</h2>
              <p className="text-sm text-muted-foreground wrap-anywhere">{ai.text}</p>
              {editable && totals.difference !== 0 && missing ? (
                <Button type="button" variant="outline" className="h-10 w-fit px-3 text-primary" onClick={() => lineActions.openPost(missing.line)}>
                  {workspace.postFields.create}
                </Button>
              ) : null}
            </section>
          ) : null}
          <section data-slot="who-signs" className="flex flex-col gap-2 rounded-xl border bg-accent p-4 text-accent-foreground">
            <h2 className="text-sm font-semibold">{who.title}</h2>
            <p className="text-sm wrap-anywhere">{who.text}</p>
          </section>
        </aside>
      </div>
      {editable ? lineActions.dialogs : null}
      {editable && submitting ? <SubmitDialog detail={detail} onClose={() => setSubmitting(false)} /> : null}
    </div>
  );
}

