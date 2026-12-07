"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DownloadIcon, MoreHorizontalIcon, RotateCcwIcon, SearchXIcon, UploadIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { FilterMenu } from "@/components/shared/filter-menu";
import { ListFooter } from "@/components/shared/list-footer";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toCsv } from "@/lib/csv";
import { downloadBytes, MIME } from "@/lib/download";
import { formatDateRange, formatDateTime } from "@/lib/format";
import { useFocusOnArrival } from "@/lib/use-focus";
import { useTransientDialog } from "@/lib/use-transient-dialog";
import { useView } from "@/lib/use-view";
import { toXlsx } from "@/lib/xlsx";
import { AddAccountButton } from "./account-actions";
import { BankingLoad } from "./banking-load";
import { BankingSkeleton } from "./banking-skeleton";
import { LinkButton, PageHeader, Truncated } from "./banking-ui";
import { useBankingRows } from "./banking-rows-provider";
import { common, fill, importsPage, m, overview } from "./content";
import { getFinancialAccounts, getImportFile, getStatementImports, postReopen, type ImportList } from "./banking-service";
import { importHref, importsView, retryHref } from "./queries";
import type { ImportDto } from "./banking-env";
import { lastDayOf, monthLabel, previousMonth, currentMonth, extensionOf } from "./rules";
import { SearchBox } from "./search-box";
import { useBankingCall, useBankingEnv, useBankingMutation, useBankingRead } from "./use-banking-api";

const TONE: Record<ImportDto["import_status"], StatusTone> = { UPLOADING: "info", NEEDS_REVIEW: "warning", COMPLETED: "success", FAILED: "danger" };

const last3From = () => previousMonth(previousMonth(currentMonth()));

export function ImportsScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const arrival = useFocusOnArrival();
  const root = embedded ? undefined : arrival;
  return (
    <div ref={root} className="flex flex-col gap-6">
      {embedded ? null : (
        <PageHeader title={importsPage.title} subtitle={importsPage.subtitle}>
          <LinkButton href="/banking/import">
            <UploadIcon aria-hidden="true" />
            {overview.importStatement}
          </LinkButton>
          <AddAccountButton />
        </PageHeader>
      )}
      <ImportsList />
    </div>
  );
}

export function ImportsList({ accountId }: { accountId?: string }) {
  const view = useView();
  const current = importsView(view.params);
  const { owner } = useBankingEnv();
  const { branch } = useBankingRows();
  const scope = accountId ? null : branch;
  const read = useBankingRead((env) =>
    getStatementImports(env, { search: current.q, branch_id: scope, financial_account_id: accountId ?? current.account, import_status: current.status, from: current.period === "last3" ? last3From() : null, page: current.page, size: current.page_size ?? "10" }),
  );
  const accounts = useBankingRead((env) => getFinancialAccounts(env, { include_inactive: true, branch_id: scope }));
  const accountOptions = [{ value: "", label: importsPage.accountAll }, ...(accounts.result?.body.data?.rows ?? []).filter((a) => a.account_type !== "CASH_TILL").map((a) => ({ value: a.financial_account_id, label: a.account_name }))];
  const statuses = [{ value: "", label: importsPage.statusAll }, ...(["UPLOADING", "NEEDS_REVIEW", "COMPLETED", "FAILED"] as const).map((value) => ({ value, label: importsPage[`status${value}`] }))];
  const periods = [
    { value: "last3", label: importsPage.periodLast3 },
    { value: "all", label: importsPage.periodAll },
  ];
  const filtered = current.q !== "" || current.status !== null || current.account !== null || current.period === "all";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
        <SearchBox label={importsPage.searchLabel} q={current.q} onSearch={view.setSearch} />
        <div className="flex flex-wrap items-center gap-2">
          {accountId ? null : <FilterMenu triggerLabel={fill(common.filterTrigger, { label: importsPage.account, value: accountOptions.find((o) => o.value === (current.account ?? ""))?.label ?? importsPage.accountAll })} value={current.account ?? ""} options={accountOptions} onChange={(next) => view.set({ account: next || null })} />}
          <FilterMenu triggerLabel={fill(common.filterTrigger, { label: importsPage.status, value: statuses.find((o) => o.value === (current.status ?? ""))?.label ?? importsPage.statusAll })} value={current.status ?? ""} options={statuses} onChange={(next) => view.set({ status: next || null })} />
          <FilterMenu triggerLabel={fill(common.filterTrigger, { label: importsPage.period, value: periods.find((o) => o.value === current.period)?.label ?? "" })} value={current.period} options={periods} onChange={(next) => view.set({ period: next === "last3" ? null : next })} />
        </div>
      </div>
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={6} />}>
        {(data) => <ImportsTable data={data} owner={owner} filtered={filtered} onClear={() => view.set({ q: null, account: null, status: null, period: null })} onPage={view.setPage} />}
      </BankingLoad>
    </div>
  );
}

function ImportsTable({ data, owner, filtered, onClear, onPage }: { data: ImportList; owner: boolean; filtered: boolean; onClear: () => void; onPage: (page: number) => void }) {
  const [reopen, setReopen] = useTransientDialog<ImportDto | null>(null);
  if (data.rows.length === 0) {
    return (
      <EmptyState icon={<SearchXIcon />} title={filtered ? m.M73Imports : m.M30NoImports} className="rounded-xl border bg-card">
        {filtered ? (
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClear}>
            {importsPage.clearFilters}
          </Button>
        ) : null}
      </EmptyState>
    );
  }
  return (
    <div className="rounded-xl border bg-card">
      {/* A phone gets a card per import: the seven-column table would hide the status and the buttons behind a sideways scroll */}
      <ul data-slot="import-cards" className="divide-y md:hidden">
        {data.rows.map((imp) => (
          <ImportRow key={imp.statement_import_id} imp={imp} owner={owner} onReopen={() => setReopen(imp)} card />
        ))}
      </ul>
      <div className="hidden md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4">{importsPage.colImported}</TableHead>
            <TableHead>{importsPage.colPeriod}</TableHead>
            <TableHead>{importsPage.colAccount}</TableHead>
            <TableHead>{importsPage.colFile}</TableHead>
            <TableHead className="text-right">{importsPage.colLines}</TableHead>
            <TableHead>{importsPage.colStatus}</TableHead>
            <TableHead className="w-28" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.rows.map((imp) => (
            <ImportRow key={imp.statement_import_id} imp={imp} owner={owner} onReopen={() => setReopen(imp)} />
          ))}
        </TableBody>
      </Table>
      </div>
      <ListFooter page={data} showing={importsPage.showing} labels={{ pagination: common.pagination, previous: common.previous, next: common.next }} onPageChange={onPage} />
      <ReopenDialog imp={reopen} onClose={() => setReopen(null)} />
    </div>
  );
}

function ImportRow({ imp, owner, onReopen, card = false }: { imp: ImportDto; owner: boolean; onReopen: () => void; card?: boolean }) {
  const router = useRouter();
  const call = useBankingCall();
  const { uploadOf } = useBankingRows();
  const period = formatDateRange(`${imp.period_month}T12:00:00+07:00`, `${lastDayOf(imp.period_month)}T12:00:00+07:00`);
  const failed = imp.import_status === "FAILED";

  function retry() {
    const probe = call((env) => getStatementImports(env, { financial_account_id: imp.account_id, import_status: "NEEDS_REVIEW", period_month: imp.period_month }));
    const existing = probe?.body.data?.rows[0];
    if (existing) {
      notify({ title: fill(m.M60, { month: monthLabel(imp.period_month) }) });
      router.push(importHref(existing));
      return;
    }
    router.push(retryHref(imp));
  }

  function download() {
    const kept = uploadOf(imp.statement_import_id);
    if (kept) {
      downloadBytes(imp.file_name, kept, MIME.octet);
      return;
    }
    const file = call((env) => getImportFile(env, imp.statement_import_id))?.body.data;
    if (!file) return;
    const ext = extensionOf(file.file_name);
    if (file.kind === "placeholder") downloadBytes(file.file_name, file.rows.map((r) => r.join(",")).join("\n"), MIME.octet);
    else if (ext === "xlsx") downloadBytes(file.file_name, toXlsx("Statement", file.columns, file.rows) as BlobPart, MIME.xlsx);
    else downloadBytes(file.file_name, toCsv(file.columns, file.rows), MIME.csv);
  }

  const actions = (
        <div className="flex items-center justify-end gap-1">
          {failed ? (
            <Button type="button" variant="outline" className="h-10 px-3" aria-label={fill(common.retryFile, { file: imp.file_name })} aria-describedby={imp.account_is_active ? undefined : `retry-${imp.statement_import_id}`} disabled={!imp.account_is_active} onClick={retry}>
              {importsPage.retry}
            </Button>
          ) : (
            <Link href={importHref(imp)} aria-label={fill(common.viewFile, { file: imp.file_name })} className="inline-flex h-10 items-center rounded-md border bg-background px-3 text-sm font-medium outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
              {common.view}
            </Link>
          )}
          <Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(common.downloadFile, { file: imp.file_name })} onClick={download}>
            <DownloadIcon aria-hidden="true" />
          </Button>
          {owner && imp.is_latest_signed_off ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="size-10" aria-label={fill(common.actionsFor, { name: imp.file_name })} />}>
                <MoreHorizontalIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="h-10" onClick={onReopen}>
                  {importsPage.reopen}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
  );

  if (card) {
    return (
      <li data-card={imp.statement_import_id} className="flex flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <Truncated text={imp.file_name} className="font-medium" />
            {failed ? (
              <>
                <span className="text-xs text-destructive wrap-anywhere">{imp.failure_reason}</span>
                {!imp.account_is_active ? (
                  <span id={`retry-${imp.statement_import_id}`} className="text-xs text-muted-foreground">
                    {owner ? m.M81 : m.M83}
                  </span>
                ) : null}
              </>
            ) : (
              <span className="text-xs text-muted-foreground wrap-anywhere">
                {imp.import_status === "NEEDS_REVIEW" && imp.review_count > 0
                  ? fill(imp.review_count === 1 ? importsPage.fileLineOne : importsPage.fileLine, { name: imp.imported_by_name ?? "", count: imp.review_count })
                  : fill(importsPage.by, { name: imp.imported_by_name ?? "" })}
              </span>
            )}
          </div>
          <StatusBadge tone={TONE[imp.import_status]}>{importsPage[`status${imp.import_status}`]}</StatusBadge>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          <div className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted-foreground">{importsPage.colAccount}</dt>
            <dd className="truncate">{imp.account_number_last4 ? `${imp.account_name} · ${fill(common.lastFour, { last4: imp.account_number_last4 })}` : imp.account_name}</dd>
          </div>
          <div className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted-foreground">{importsPage.colPeriod}</dt>
            <dd>{period}</dd>
          </div>
          <div className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted-foreground">{importsPage.colImported}</dt>
            <dd className="text-muted-foreground">{formatDateTime(imp.imported_at)}</dd>
          </div>
          <div className="flex min-w-0 flex-col">
            <dt className="text-xs text-muted-foreground">{importsPage.colLines}</dt>
            <dd className="font-numeric tabular-nums">{imp.line_count}</dd>
          </div>
        </dl>
        {actions}
      </li>
    );
  }

  return (
    <TableRow data-row={imp.statement_import_id}>
      <TableCell className="px-4 whitespace-nowrap text-muted-foreground">{formatDateTime(imp.imported_at)}</TableCell>
      <TableCell className="whitespace-nowrap">{period}</TableCell>
      <TableCell className="max-w-56">
        <Truncated text={imp.account_name} className="font-medium" />
        {imp.account_number_last4 ? <span className="block text-xs text-muted-foreground">{fill(common.lastFour, { last4: imp.account_number_last4 })}</span> : null}
      </TableCell>
      <TableCell className="max-w-64">
        <Truncated text={imp.file_name} />
        {failed ? (
          <>
            <span className="block truncate text-xs text-destructive">{imp.failure_reason}</span>
            {!imp.account_is_active ? (
              <span id={`retry-${imp.statement_import_id}`} className="block text-xs text-muted-foreground">
                {owner ? m.M81 : m.M83}
              </span>
            ) : null}
          </>
        ) : (
          <span className="block truncate text-xs text-muted-foreground">
            {imp.import_status === "NEEDS_REVIEW" && imp.review_count > 0
              ? fill(imp.review_count === 1 ? importsPage.fileLineOne : importsPage.fileLine, { name: imp.imported_by_name ?? "", count: imp.review_count })
              : fill(importsPage.by, { name: imp.imported_by_name ?? "" })}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right font-numeric tabular-nums">{imp.line_count}</TableCell>
      <TableCell>
        <StatusBadge tone={TONE[imp.import_status]}>{importsPage[`status${imp.import_status}`]}</StatusBadge>
      </TableCell>
      <TableCell>
        {actions}
      </TableCell>
    </TableRow>
  );
}

function ReopenDialog({ imp, onClose }: { imp: ImportDto | null; onClose: () => void }) {
  const { pending, call } = useBankingMutation();
  const [last, setLast] = useState<ImportDto | null>(null);
  const shown = imp ?? last;
  if (imp && imp !== last) setLast(imp);
  return (
    <AppDialog
      icon={<RotateCcwIcon />}
      iconTone="warning"
      open={imp !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      closeLabel={common.close}
      title={importsPage.reopenTitle}
      description={shown ? fill(m.M28, { month: monthLabel(shown.period_month), account: shown.account_name }) : undefined}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {common.cancel}
          </Button>
          <PendingButton
            compact
            type="button"
            pending={pending}
            onClick={() =>
              shown?.reconciliation_id &&
              call((env) => postReopen(env, shown.reconciliation_id!), {
                onOk: (result) => {
                  notify({ title: result.body.message });
                  onClose();
                },
              })
            }
          >
            {importsPage.reopenConfirm}
          </PendingButton>
        </>
      }
    />
  );
}

