"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { EmptyState } from "@/components/shared/empty-state";
import { ScreenLoad, useScreenLoad } from "@/components/shared/screen-load";
import { SearchBox } from "@/components/shared/search-box";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { THIS_MONTH } from "@/lib/finance-figures";
import { formatDay, formatDateRange, formatMonthShort, lastDayOf } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { cn } from "@/lib/utils";
import { dotOf } from "./categories-screen";
import { answers, fill, labels, rulesPage } from "./content";
import { ListSkeleton } from "./list-skeleton";
import { PageHeader } from "./page-header";
import { TableFootnote } from "./table-footnote";
import { DeleteRuleDialog, RuleDialog, ruleLabel } from "./rule-dialog";
import { listRules, updateRule } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useViewer } from "./use-viewer";

export function RulesScreen() {
  const root = useFocusOnArrival();
  const view = useView();
  const viewer = useViewer(null);
  const { rows: stored } = useFinanceRows();
  const rows = stored;
  const load = useScreenLoad({ ms: 0, failed: false });
  const [dialog, setDialog] = useTransientDialog<{ kind: "add" } | { kind: "edit" | "delete"; id: string } | null>(null);
  const call = useFinanceCall();
  const q = view.params.get("q") ?? "";
  const answer = viewer.user ? listRules(rows, { user: viewer.user }, { search: q }).data : null;
  const month = formatMonthShort(THIS_MONTH).split(" ")[0];
  const range = formatDateRange(`${THIS_MONTH}-01T12:00:00+07:00`, `${lastDayOf(THIS_MONTH)}T12:00:00+07:00`);
  const current = dialog && "id" in dialog ? answer?.items.find((item) => item.rule_id === dialog.id) : undefined;
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader
        crumbs={[{ label: labels.financialRecords }, { label: "Categories", href: "/financial-records/categories" }, { label: "Rules" }]}
        title={rulesPage.heading}
        subtitle={rulesPage.subtitle}
      />
      <ScreenLoad
        state={viewer.ready ? load.state : "loading"}
        skeleton={<ListSkeleton rows={5} />}
        errorText={answers.loadFailed}
        errorHint={answers.loadFailedText}
        retryLabel={labels.tryAgain}
        onRetry={() => {
          load.retry();
        }}
      >
        <SearchBox label={rulesPage.search} q={q} onSearch={view.setSearch} />
        {answer && answer.items.length === 0 ? (
          <section className="rounded-xl border bg-card">
            <EmptyState title={rulesPage.noMatch.title} text={fill(rulesPage.noMatch.text, { search: q.trim() })}>
              <Button type="button" variant="outline" className="h-10 px-4" onClick={() => view.set({ q: null })}>
                {labels.clearSearch}
              </Button>
            </EmptyState>
          </section>
        ) : (
          <section data-slot="rules-card" className="rounded-xl border bg-card">
            <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
              <div>
                <h2 className="text-base font-semibold">{rulesPage.cardTitle}</h2>
                <p data-slot="rules-count" className="text-sm text-muted-foreground">{fill(rulesPage.cardSub, { n: answer?.total ?? 0 })}</p>
              </div>
              <Button type="button" variant="outline" className="h-10 gap-2 px-3" onClick={() => setDialog({ kind: "add" })}>
                <PlusIcon aria-hidden="true" />
                {rulesPage.add}
              </Button>
            </div>
            {/* A phone gets a card per rule: the five-column table would hide the switch and the buttons behind a sideways scroll */}
            <ul data-slot="rule-cards" className="divide-y border-y md:hidden">
              {(answer?.items ?? []).map((rule) => (
                <li key={rule.rule_id} data-card={rule.rule_id} className="flex flex-col gap-3 px-5 py-4">
                  <span className="flex items-start gap-2 wrap-anywhere">
                    <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", dotOf(rows.categories.find((c) => c.category_id === rule.category_id)?.color ?? "grey"))} />
                    <span className="flex flex-col">
                      <span className="font-medium">{ruleLabel(rule)}</span>
                      <span className="text-xs text-muted-foreground">{`${fill(rulesPage.addedBy, { name: rule.created_by_name, date: formatDay(rule.created_at.slice(0, 10)) })}${rule.is_active ? "" : ` · ${rulesPage.off}`}`}</span>
                    </span>
                  </span>
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="min-w-0 wrap-anywhere">
                      {rule.category_name}
                      <span className="block text-xs text-muted-foreground">{fill(rulesPage.columnMatches, { month })}: {rule.matches_in_month}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Switch checked={rule.is_active} disabled={call.isPending(`rule-${rule.rule_id}`)} aria-label={fill(rulesPage.toggleLabel, { rule: ruleLabel(rule) })} onCheckedChange={(on) => call.run(`rule-${rule.rule_id}`, (current_rows, caller) => updateRule(current_rows, caller, rule.rule_id, { is_active: on }))} />
                      <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(rulesPage.editLabel, { rule: ruleLabel(rule) })} onClick={() => setDialog({ kind: "edit", id: rule.rule_id })}> <PencilIcon aria-hidden="true" /> </Button>
                      <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(rulesPage.deleteLabel, { rule: ruleLabel(rule) })} onClick={() => setDialog({ kind: "delete", id: rule.rule_id })}> <Trash2Icon aria-hidden="true" /> </Button>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <div className="relative hidden overflow-x-auto md:block">
              <table className="w-full min-w-[40rem] text-sm">
                <thead>
                  <tr className="border-y bg-muted/40 text-left text-xs whitespace-nowrap text-muted-foreground">
                    <th scope="col" className="px-5 py-2.5 font-medium">{rulesPage.columnRule}</th>
                    <th scope="col" className="w-56 px-3 py-2.5 font-medium">{rulesPage.columnCategory}</th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">{fill(rulesPage.columnMatches, { month })}</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">{rulesPage.columnActive}</th>
                    <th scope="col" className="w-24 px-3 py-2.5"><span className="sr-only">{rulesPage.actions}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {(answer?.items ?? []).map((rule) => (
                    <tr key={rule.rule_id} data-row={rule.rule_id} className="border-b last:border-b-0">
                      <td className="px-5 py-2">
                        <span className="flex items-start gap-2 wrap-anywhere">
                          <span aria-hidden="true" className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", dotOf(rows.categories.find((c) => c.category_id === rule.category_id)?.color ?? "grey"))} />
                          <span className="flex flex-col">
                            <span className="font-medium">{ruleLabel(rule)}</span>
                            <span className="text-xs text-muted-foreground">{`${fill(rulesPage.addedBy, { name: rule.created_by_name, date: formatDay(rule.created_at.slice(0, 10)) })}${rule.is_active ? "" : ` · ${rulesPage.off}`}`}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2 wrap-anywhere">{rule.category_name}</td>
                      <td className="px-3 py-2 text-right font-numeric tabular-nums">{rule.matches_in_month}</td>
                      <td className="px-3 py-2">
                        <Switch checked={rule.is_active} disabled={call.isPending(`rule-${rule.rule_id}`)} aria-label={fill(rulesPage.toggleLabel, { rule: ruleLabel(rule) })} onCheckedChange={(on) => call.run(`rule-${rule.rule_id}`, (current_rows, caller) => updateRule(current_rows, caller, rule.rule_id, { is_active: on }))} />
                      </td>
                      <td className="px-3 py-2">
                        <span className="flex">
                          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(rulesPage.editLabel, { rule: ruleLabel(rule) })} onClick={() => setDialog({ kind: "edit", id: rule.rule_id })}>
                            <PencilIcon aria-hidden="true" />
                          </Button>
                          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(rulesPage.deleteLabel, { rule: ruleLabel(rule) })} onClick={() => setDialog({ kind: "delete", id: rule.rule_id })}>
                            <Trash2Icon aria-hidden="true" />
                          </Button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        <TableFootnote>{fill(rulesPage.footnote, { month, range })}</TableFootnote>
      </ScreenLoad>
      {dialog?.kind === "add" ? <RuleDialog onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "edit" && current ? <RuleDialog rule={current} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "delete" && current ? <DeleteRuleDialog rule={current} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

export function RulesFallback() {
  return (
    <div className="flex flex-col gap-6">
      <h1 tabIndex={-1} className="text-2xl font-semibold outline-none">
        {rulesPage.heading}
      </h1>
      <ListSkeleton rows={5} />
    </div>
  );
}
