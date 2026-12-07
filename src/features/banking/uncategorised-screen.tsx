"use client";

import Link from "next/link";
import { shortBankDescription } from "@/lib/bank-description";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightIcon, CheckIcon, MoreHorizontalIcon, SparklesIcon, UploadIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { ListFooter } from "@/components/shared/list-footer";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useViewer } from "@/components/layout/use-viewer";
import { formatDate, formatDayMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useView } from "@/lib/use-view";
import { AddAccountButton } from "./account-actions";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { LinkButton, PageHeader, Truncated } from "./banking-ui";
import { CategoryPicker, SuggestionLabel } from "./category-picker";
import { common, fill, m, overview, uncategorised } from "./content";
import { getStatementLines, ok, type LineDto, type LinesBody } from "./banking-service";
import { convert } from "./rules";
import { useBankingRows } from "./banking-rows-provider";
import { LineError, useLineActions, type FailedSave } from "./import/shared";
import { useBankingEnv, useBankingRead } from "./use-banking-api";
import type { TransactionCategory } from "@/lib/types/banking";
import { cn } from "@/lib/utils";

export const signed = (amount: number, currency: "USD" | "KHR") => `${amount < 0 ? "−" : "+"}${formatMoney(Math.abs(amount), currency)}`;
export const day = (date: string) => formatDate(`${date}T12:00:00+07:00`);
/** "28 Sep": the queue is one list of recent lines, so its dates leave the year out */
const shortDay = (date: string) => formatDayMonth(`${date}T12:00:00+07:00`);
/** The queue shows eight lines per page unless the URL requests another size. */
const PAGE_SIZE = 8;

export function UncategorisedScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const arrival = useFocusOnArrival();
  const root = embedded ? undefined : arrival;
  const view = useView();
  const viewer = useViewer(null);
  const { owner, ready } = useBankingEnv();
  const sizeParam = view.params.get("page_size");
  const size = sizeParam !== null && /^[1-9]\d*$/.test(sizeParam) ? sizeParam : String(PAGE_SIZE);
  const page = view.params.get("page");
  const { branch } = useBankingRows();
  const scopeName = branch === null ? null : (viewer.branches.find((b) => b.branch_id === branch)?.branch_name ?? null);
  const branchName = viewer.ownBranch?.branch_name ?? "";
  const read = useBankingRead((env) => {
    const rows = getStatementLines(env, { uncategorised: true, branch_id: branch, page, size });
    if (!rows.body.data) return rows as never;
    const all = getStatementLines(env, { uncategorised: true, branch_id: branch }).body.data;
    return ok({ ...rows.body.data, total_all: all?.total ?? 0, with_suggestion_all: all?.with_suggestion ?? 0, first_import: all?.rows[0]?.statement_import_id ?? null, rate: env.rate, categories: env.rows.categories });
  });
  const { apply: send, pending, busy, failed, retry } = useLineActions({ inline: true });
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function apply(body: LinesBody) {
    send(body, { onOk: () => setSelected(new Set()) });
  }

  return (
    <div ref={root} className="flex flex-col gap-6">
      {embedded ? null : (
        <PageHeader title={overview.title} subtitle={!ready ? undefined : owner ? (scopeName ? fill(overview.subtitleBranch, { branch_name: scopeName }) : overview.subtitle) : fill(overview.subtitleManager, { branch_name: branchName, rule: m.M11 })}>
          <LinkButton href="/banking/import">
            <UploadIcon aria-hidden="true" />
            {overview.importStatement}
          </LinkButton>
          <AddAccountButton variant="outline" />
        </PageHeader>
      )}
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => {
          const rate = data.rate;
          const allOnPage = data.rows.length > 0 && data.rows.every((line) => selected.has(line.statement_line_id));
          const someOnPage = !allOnPage && data.rows.some((line) => selected.has(line.statement_line_id));
          const toggle = (id: string, on: boolean) => setSelected((current) => new Set(on ? [...current, id] : [...current].filter((x) => x !== id)));
          if (data.total_all === 0) {
            return (
              <EmptyState icon={<CheckIcon />} title={m.M30AllCaughtUpTitle} text={uncategorised.allCaughtText} className="rounded-xl border bg-card" />
            );
          }
          return (
            <>
              <div role="status" className="flex gap-3 rounded-lg border border-primary/20 bg-accent/60 p-4 text-sm">
                <SparklesIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="font-medium">{fill(m.M08Banner, { count: data.with_suggestion_all, total: data.total_all })}</p>
                  <p className="text-muted-foreground">{m.M08Text}</p>
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border bg-card" data-slot="queue">
                {selected.size > 0 ? (
                  <div role="group" aria-label={fill(uncategorised.selected, { count: selected.size })} className="flex flex-col gap-3 border-b bg-accent px-4 py-3 sm:flex-row sm:items-center" data-slot="selection-bar">
                    <div className="flex flex-col gap-x-3 sm:flex-row sm:items-baseline">
                      <span className="text-sm font-medium text-accent-foreground">{fill(uncategorised.selected, { count: selected.size })}</span>
                      <span className="text-sm text-muted-foreground">{m.M25}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                      <CategoryPicker categories={data.categories} value={null} label={uncategorised.changeCategory} placeholder={uncategorised.changeCategory} disabled={pending} className="w-auto min-w-40 bg-background text-foreground data-placeholder:text-foreground dark:bg-input/30" onChange={(id) => apply({ action: "SET_CATEGORY", statement_line_ids: [...selected], transaction_category_id: id })} />
                      <Button type="button" className="h-10 px-4" disabled={pending} onClick={() => apply({ action: "ACCEPT_SUGGESTION", statement_line_ids: [...selected] })}>
                        <CheckIcon aria-hidden="true" />
                        {uncategorised.acceptSuggestions}
                      </Button>
                    </div>
                  </div>
                ) : null}
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10 px-4">
                        <Checkbox aria-label={uncategorised.selectAll} checked={allOnPage} indeterminate={someOnPage} onCheckedChange={(on) => setSelected(on ? new Set(data.rows.map((l) => l.statement_line_id)) : new Set())} />
                      </TableHead>
                      <TableHead className={HEAD}>{uncategorised.colDate}</TableHead>
                      <TableHead className={HEAD}>{uncategorised.colDescription}</TableHead>
                      {owner ? <TableHead className={HEAD}>{uncategorised.colBranch}</TableHead> : null}
                      <TableHead className={cn(HEAD, "text-right")}>{uncategorised.colAmount}</TableHead>
                      <TableHead className={HEAD}>{uncategorised.colCategory}</TableHead>
                      <TableHead className="w-24" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rows.map((line) => (
                      <LineRow key={line.statement_line_id} line={line} owner={owner} rate={rate} categories={data.categories} selected={selected.has(line.statement_line_id)} onSelect={(on) => toggle(line.statement_line_id, on)} busy={pending && busy === line.statement_line_id} lost={failed[line.statement_line_id]} onRetry={() => retry(line.statement_line_id)} onApply={apply} />
                    ))}
                  </TableBody>
                </Table>
                <ListFooter page={data} showing={uncategorised.showing} labels={{ pagination: common.pagination, previous: common.previous, next: common.next }} onPageChange={view.setPage} />
              </div>
              <Footer first={data.first_import} />
            </>
          );
        }}
      </BankingLoad>
    </div>
  );
}

/** The column heads of the queue: quiet, as in the design, so the lines carry the weight */
const HEAD = "font-normal text-muted-foreground";

function Footer({ first }: { first: string | null }) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">{m.M20}</p>
      <Button type="button" variant="outline" className="h-10 px-4" disabled={first === null} onClick={() => first && router.push(`/banking/import/${first}?step=reconcile`)}>
        {uncategorised.continueRecon}
        <ArrowRightIcon aria-hidden="true" />
      </Button>
    </div>
  );
}

function LineRow({ line, owner, rate, categories, selected, onSelect, busy, lost, onRetry, onApply }: { line: LineDto; owner: boolean; rate: number | null; categories: TransactionCategory[]; selected: boolean; onSelect: (on: boolean) => void; busy: boolean; lost: FailedSave | undefined; onRetry: () => void; onApply: (body: LinesBody) => void }) {
  const usd = line.currency === "KHR" ? convert(Math.abs(line.amount), "KHR", "USD", rate) : null;
  const id = line.statement_line_id;
  const chosen = lost?.transaction_category_id ?? line.suggested_category_id;
  return (
    <TableRow data-row={id} data-state={selected ? "selected" : undefined} className="data-[state=selected]:bg-accent hover:data-[state=selected]:bg-accent">
      <TableCell className="px-4">
        <Checkbox aria-label={fill(uncategorised.selectLine, { description: line.description })} checked={selected} onCheckedChange={(on) => onSelect(!!on)} />
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">{shortDay(line.line_date)}</TableCell>
      <TableCell className="max-w-64">
        <Truncated text={shortBankDescription(line.description).text} full={line.description} className="font-medium" />
        <Truncated text={line.account_name} className="text-xs text-muted-foreground" />
      </TableCell>
      {owner ? <TableCell className="max-w-40 text-sm">{line.branch_name ?? common.businessWide}</TableCell> : null}
      <TableCell className="text-right">
        <span className={cn("block font-numeric whitespace-nowrap tabular-nums", line.amount > 0 && "text-success", line.amount < 0 && "text-destructive")}>{signed(line.amount, line.currency)}</span>
        {line.currency === "KHR" ? <span className="block font-numeric text-xs whitespace-nowrap tabular-nums text-muted-foreground">{fill(uncategorised.approxUsd, { currency: line.currency, amount: usd === null ? common.noFigure : formatMoney(usd, "USD") })}</span> : null}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <CategoryPicker categories={categories} value={chosen} suggested={!lost?.transaction_category_id} label={fill(uncategorised.categoryFor, { description: line.description })} placeholder={uncategorised.chooseCategory} disabled={busy} className="w-auto min-w-0 md:h-8" onChange={(category) => onApply({ action: "SET_CATEGORY", statement_line_ids: [id], transaction_category_id: category })} />
          <SuggestionLabel line={line} />
        </div>
        {lost ? <LineError disabled={busy} onRetry={onRetry} /> : null}
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(uncategorised.accept, { description: line.description })} disabled={busy || line.suggested_category_id === null} onClick={() => (line.match_status === "SUGGESTED" ? onApply({ action: "SET_CATEGORY", statement_line_ids: [id], transaction_category_id: line.suggested_category_id }) : onApply({ action: "ACCEPT_SUGGESTION", statement_line_ids: [id] }))}>
            <CheckIcon aria-hidden="true" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(uncategorised.rowMenu, { description: line.description })} />}>
              <MoreHorizontalIcon aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem className="h-10" render={<Link href={`/banking/import/${line.statement_import_id}?step=review`} />}>
                {uncategorised.reviewInImport}
              </DropdownMenuItem>
              <DropdownMenuItem className="h-10" render={<Link href={`/banking/accounts/${line.account_id}`} />}>
                {uncategorised.openAccount}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}
