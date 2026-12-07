"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { FileSpreadsheetIcon, TriangleAlertIcon, UploadCloudIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useFocusOnArrival } from "@/lib/use-focus";
import { cn } from "@/lib/utils";
import { BankingLoad } from "../banking-load";
import { BankingSkeleton } from "../banking-skeleton";
import { PageHeader, SelectField } from "../banking-ui";
import { fill, importFlow, m } from "../content";
import { MAX_FILE_BYTES } from "../rules";
import { getFinancialAccounts, getStatementImport, ok, type AccountDto } from "../banking-service";
import { accountLabel, currentMonth, formatFileSize, monthLabel, monthStart } from "../rules";
import { StepIndicator } from "./step-indicator";
import { useBankingRows } from "../banking-rows-provider";
import { useBankingEnv, useBankingRead } from "../use-banking-api";
import { attachStatementFileAction, captureBankStatementAction, cleanupCapturedStatementAction, submitStatementAction, validateStatementRowsAction } from "../actions";
import type { SubmitStatementLine } from "@/lib/api/banking";

type Problem = { code: string; message: string; detail?: string } | null;

const safeFrom = (from: string | null) => (from && from.startsWith("/banking") ? from : "/banking");

export function UploadStep() {
  const root = useFocusOnArrival();
  const params = useSearchParams();
  const read = useBankingRead((env) => getFinancialAccounts(env, { include_inactive: false }));
  return (
    <div ref={root} className="flex flex-col gap-6">
      <PageHeader title={importFlow.title} subtitle={importFlow.uploadSubtitle} />
      <StepIndicator current={1} />
      <BankingLoad read={read} skeleton={<BankingSkeleton cards={0} rows={5} />}>{(data) => <UploadForm key={params.toString()} accounts={data.rows.filter((a) => a.account_type !== "CASH_TILL" && a.is_active)} />}</BankingLoad>
    </div>
  );
}
function UploadForm({ accounts }: { accounts: AccountDto[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const { owner, env } = useBankingEnv();
  const { refresh } = useBankingRows();
  const [pending, setPending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const failedId = params.get("failed");
  const failedRead = useBankingRead((env) => (failedId ? getStatementImport(env, failedId) : ok(null)));
  const failure = failedRead.state === "ready" ? (failedRead.result?.body.data ?? null) : null;
  const prefill = accounts.find((a) => a.financial_account_id === params.get("account"));
  const [departed, setDeparted] = useState(false);
  const stuck = !departed && failure !== null && !failure.account_is_active && params.get("account") === failure.account_id ? failure : null;
  const [accountId, setAccountId] = useState(prefill?.financial_account_id ?? "");
  const account = stuck ? undefined : accounts.find((a) => a.financial_account_id === accountId);
  const periods = account?.allowed_periods ?? [];
  const wantedPeriod = params.get("period");
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  const [processed, setProcessed] = useState<{ rows: number; invalid: number; duplicates: number; issues: number; outside: number } | null>(null);
  // The rows to save: every row read with a date, an amount and a direction, in a month open for import.
  // A bank export can cover several months (this month, last month, last 3 or 6 months): each month is saved as its own statement.
  const [lines, setLines] = useState<SubmitStatementLine[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const from = safeFrom(params.get("from"));

  function reset(keepFile = false) {
    setProcessed(null);
    setLines([]);
    setChosen([]);
    setProblem(null);
    if (!keepFile) setFile(null);
  }

  const canUpload = stuck === null && account !== undefined;
  const months = [...new Set(lines.map((line) => monthStart(line.transaction_date)))].sort();
  const linesOf = (month: string) => lines.filter((line) => monthStart(line.transaction_date) === month);
  const chosenLines = lines.filter((line) => chosen.includes(monthStart(line.transaction_date)));

  function chooseFile(next: File | null) {
    // One file at a time: a second one dropped mid-upload would race the first
    if (!next || !canUpload || pending) return;
    // Dropping a file skips the picker's `accept`: check the type and size here, before uploading
    if (!/\.(csv|xlsx|pdf)$/i.test(next.name)) return setProblem({ code: "FILE_TYPE", message: importFlow.fileType });
    if (next.size > MAX_FILE_BYTES) return setProblem({ code: "FILE_TOO_LARGE", message: importFlow.fileTooLarge });
    setFile(next);
    setProcessed(null);
    setLines([]);
    setChosen([]);
    setProblem(null);
    void upload(next);
  }

  async function upload(next: File) {
    if (!account || !env) return;
    setPending(true);
    try {
      const form = new FormData();
      form.append("file", next);
      const capture = await captureBankStatementAction(form);
      if (!capture.ok) throw new Error(capture.message);
      const cleanup = await cleanupCapturedStatementAction({
        transactions: capture.data.transactions.map((row, index) => ({ ...row, row_id: `row-${index + 1}` })),
      });
      if (!cleanup.ok) throw new Error(cleanup.message);
      // The statement's own currency (printed on it, or on its rows) must be the account's: a KHR statement
      // imported into a USD account would turn 3,000 riel into $3,000
      const statementCurrencies = [...new Set([capture.data.currency, ...cleanup.data.transactions.map((row) => row.original.original_currency)].filter((value): value is "USD" | "KHR" => value === "USD" || value === "KHR"))];
      const differing = account.currency ? statementCurrencies.filter((value) => value !== account.currency) : [];
      if (account.currency && differing.length > 0) {
        setProblem({
          code: "STATEMENT_CURRENCY_MISMATCH",
          message: fill(importFlow.currencyMismatch, { statement: statementCurrencies.join(" and "), account: account.account_name, currency: account.currency }),
          detail: importFlow.currencyMismatchHint,
        });
        return;
      }
      const currency = account.currency ?? capture.data.currency;
      if (currency !== "USD" && currency !== "KHR") throw new Error("The account currency is missing; statement rows cannot be validated safely.");
      const validation = await validateStatementRowsAction({
        account: {
          financial_account_id: account.financial_account_id,
          account_type: account.account_type,
          currency,
          branch_id: account.branch_id,
          is_business_wide: account.branch_id === null,
          is_active: account.is_active,
        },
        active_branch_ids: env.branches.filter((branch) => branch.is_active).map((branch) => branch.branch_id),
        rows: cleanup.data.transactions.map((row) => ({ ...row.original, row_id: row.row_id, description: row.description, counterparty_name: row.counterparty_name ?? null, branch_id: account.branch_id })),
      });
      if (!validation.ok) throw new Error(validation.message);
      const readable = cleanup.data.transactions.flatMap((row): SubmitStatementLine[] => {
        const original = row.original;
        const amount = Number(original.original_amount);
        if (!original.transaction_type || !Number.isFinite(amount) || amount === 0) return [];
        const signed = original.transaction_type === "EXPENSE" ? -Math.abs(amount) : Math.abs(amount);
        const balance = original.balance_after === null || original.balance_after === undefined ? null : Number(original.balance_after);
        return [{
          transaction_date: original.transaction_date,
          description: (row.description || original.description).slice(0, 500),
          amount: Math.round(signed * 100) / 100,
          reference_number: original.reference_number ? original.reference_number.slice(0, 50) : null,
          balance: balance !== null && Number.isFinite(balance) ? balance : null,
          // The row's own currency, so the finance service checks it against the account too
          currency: original.original_currency ?? currency,
        }];
      });
      const open = new Set(periods);
      const inMonth = readable.filter((line) => open.has(monthStart(line.transaction_date)));
      const found = [...new Set(inMonth.map((line) => monthStart(line.transaction_date)))];
      setLines(inMonth);
      setChosen(wantedPeriod && found.includes(wantedPeriod) ? [wantedPeriod] : found);
      setProcessed({ rows: cleanup.data.transactions.length, invalid: cleanup.data.transactions.length - readable.length, duplicates: validation.data.counts.duplicated, issues: cleanup.data.transactions.reduce((count, row) => count + (row.issues?.length ?? 0), 0), outside: readable.length - inMonth.length });
    } catch (error) {
      setProblem({ code: "STATEMENT_PROCESSING_FAILED", message: error instanceof Error ? error.message : "The statement could not be processed." });
    } finally {
      setPending(false);
    }
  }

  function cancel() {
    router.push(from);
  }

  const ready = chosenLines.length > 0 && !pending && !saving && account !== undefined;

  async function save() {
    if (!ready || !account) return;
    setSaving(true);
    setProblem(null);
    // Oldest month first: months are reconciled and signed off in order
    const saved: { month: string; importJobId: string }[] = [];
    let result: Awaited<ReturnType<typeof submitStatementAction>> | null = null;
    for (const month of months.filter((mo) => chosen.includes(mo))) {
      result = await submitStatementAction({ financial_account_id: account.financial_account_id, lines: linesOf(month) }).catch(() => null);
      if (!result || !result.ok) break;
      saved.push({ month, importJobId: result.data.import_job_id });
      // The file stays with the month it was imported for; a failure here never undoes the import
      if (file) {
        const kept = new FormData();
        kept.set("file", file);
        await attachStatementFileAction(result.data.import_job_id, kept).catch(() => null);
      }
    }
    if (saved.length > 0) {
      // Reload the banking rows first: the import page reads them, and they were loaded before this import existed
      // (without this it showed "This account doesn't exist" for the new import).
      await refresh();
    }
    if (result && result.ok) {
      router.push(`/banking/import/${saved[0].importJobId}`);
      return;
    }
    if (saved.length > 0) {
      const failed = months.filter((mo) => chosen.includes(mo) && !saved.some((s) => s.month === mo));
      setLines((all) => all.filter((line) => !saved.some((s) => s.month === monthStart(line.transaction_date))));
      setChosen(failed);
      setSaving(false);
      setProblem({
        code: "STATEMENT_SAVE_PARTIAL",
        message: fill(importFlow.savedSome, { saved: saved.map((s) => monthLabel(s.month)).join(", "), failed: failed.map(monthLabel).join(", ") }),
        detail: result && !result.ok ? result.message : undefined,
      });
      return;
    }
    setSaving(false);
    setProblem({
      code: "STATEMENT_SAVE_FAILED",
      // 404/503: the AI service without /ai/import/submit (not redeployed yet) or without FINANCE_SERVICE_URL
      message: result && !result.ok && (result.status === 404 || result.status === 503) ? importFlow.saveUnavailable : importFlow.saveFailed,
      detail: result && !result.ok && result.status !== 404 ? result.message : undefined,
    });
  }
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5" aria-labelledby="upload-title">
          <h2 id="upload-title" className="text-lg font-semibold">
            {importFlow.uploadTitle}
          </h2>
          <div className="grid grid-cols-1 gap-4">
            <SelectField
              field="financial_account_id"
              label={importFlow.accountLabel}
              placeholder={accounts.length === 0 ? importFlow.noAccounts : importFlow.accountPlaceholder}
              value={stuck ? stuck.account_id : accountId}
              options={accounts.map((a) => ({ value: a.financial_account_id, label: accountLabel(a.account_name, a.account_number_last4) }))}
              disabled={accounts.length === 0 || pending}
              shown={stuck ? { value: stuck.account_id, label: accountLabel(stuck.account_name, stuck.account_number_last4) } : undefined}
              onChange={(next) => {
                reset();
                setDeparted(true);
                setAccountId(next);
              }}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{importFlow.fileLabel}</span>
            {failure ? (
              <p role="status" data-slot="failure-reason" className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
                <span className="wrap-anywhere">{fill(importFlow.failedNotice, { file: failure.file_name, reason: failure.failure_reason ?? "" })}</span>
              </p>
            ) : null}
            {stuck ? (
              <p data-slot="deactivated-notice" role="status" className="rounded-xl border-2 border-dashed bg-muted/40 p-6 text-center text-sm text-muted-foreground">
                {owner ? m.M81 : m.M83}
              </p>
            ) : (
              <>
                <input
                  ref={fileInput}
                  type="file"
                  disabled={!canUpload}
                  accept=".csv,.xlsx,.pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
                  aria-label={importFlow.fileLabel}
                  className="sr-only"
                  onChange={(event) => {
                    chooseFile(event.target.files?.[0] ?? null);
                    event.target.value = "";
                  }}
                />
                <div
                  data-slot="drop-zone"
                  aria-disabled={!canUpload || undefined}
                  aria-describedby={canUpload ? undefined : "drop-hint"}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    const dropped = event.dataTransfer.files?.[0];
                    if (dropped) chooseFile(dropped);
                  }}
                  className={cn("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-6 text-center", problem && "border-destructive", !canUpload && "bg-muted/40 text-muted-foreground")}
                >
                  {file ? (
                    <div className="flex w-full flex-col items-center gap-3">
                      <FileSpreadsheetIcon aria-hidden="true" className="size-8 text-muted-foreground" />
                      <p className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2">
                        <span className="font-medium wrap-anywhere" data-slot="file-name">
                          {file.name}
                        </span>
                        <span className="text-sm text-muted-foreground" data-slot="file-size">
                          {formatFileSize(file.size)}
                        </span>
                      </p>
                      {pending ? <p className="text-sm text-muted-foreground">{m.M26}</p> : null}
                      {processed ? <p className="text-sm text-success" role="status">AI capture, cleanup, and validation completed. No statement import was saved.</p> : null}
                      <div className="flex flex-wrap justify-center gap-2">
                        <Button type="button" variant="outline" className="h-10 px-4" disabled={!canUpload} onClick={() => fileInput.current?.click()}>
                          {importFlow.replace}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <UploadCloudIcon aria-hidden="true" className="size-8 text-muted-foreground" />
                      <p className="text-sm">{importFlow.dropText}</p>
                      <p className="text-xs text-muted-foreground">{importFlow.hint}</p>
                      <Button type="button" variant="outline" className="h-10 px-4" disabled={!canUpload} onClick={() => fileInput.current?.click()}>
                        {importFlow.browse}
                      </Button>
                    </>
                  )}
                </div>
              </>
            )}
            {canUpload || stuck ? null : (
              <p id="drop-hint" data-slot="drop-hint" className="text-sm text-muted-foreground">
                {importFlow.chooseAccountFirst}
              </p>
            )}
            {problem ? (
              <div role="alert" data-tone="error" className="flex gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
                <TriangleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-destructive" />
                <div className="flex flex-col gap-1">
                  <p className="font-medium">{problem.message}</p>
                  {problem.detail ? <p className="text-muted-foreground">{problem.detail}</p> : null}
                </div>
              </div>
            ) : null}
            {processed ? (
              <div className="flex flex-col gap-1 rounded-lg border p-4 text-sm" data-slot="processing-result">
                <p className="font-medium">{fill(importFlow.readyRows, { count: chosenLines.length })}</p>
                {months.length > 0 ? (
                  <fieldset className="my-2 flex flex-col gap-1" data-slot="statement-months">
                    <legend className="text-sm font-medium">{importFlow.monthsTitle}</legend>
                    <p className="text-xs text-muted-foreground">{importFlow.monthsHint}</p>
                    {months.map((month) => {
                      const label = fill(importFlow.monthRows, { month: monthLabel(month), count: linesOf(month).length });
                      return (
                        <label key={month} className="flex min-h-10 items-center gap-3">
                          <Checkbox
                            aria-label={label}
                            checked={chosen.includes(month)}
                            disabled={saving}
                            onCheckedChange={(checked) => setChosen((all) => (checked === true ? [...all, month] : all.filter((mo) => mo !== month)))}
                          />
                          <span>{label}</span>
                          {month === currentMonth() ? <span className="text-xs text-muted-foreground">({importFlow.monthInProgress})</span> : null}
                        </label>
                      );
                    })}
                    {chosen.length === 0 ? <p className="text-sm text-destructive">{importFlow.noMonthChosen}</p> : null}
                  </fieldset>
                ) : null}
                {processed.duplicates > 0 ? <p className="text-muted-foreground">{fill(importFlow.possibleDuplicates, { count: processed.duplicates })}</p> : null}
                {processed.invalid > 0 ? <p className="text-muted-foreground">{fill(importFlow.unreadableRows, { count: processed.invalid })}</p> : null}
                {processed.outside > 0 ? <p className="text-muted-foreground">{fill(importFlow.outsideRows, { count: processed.outside })}</p> : null}
                <p className="mt-1 text-muted-foreground">{importFlow.reviewNext}</p>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={cancel}>
              {importFlow.cancel}
            </Button>
            <Button type="button" className="h-10 px-4" disabled={!ready} aria-busy={saving || undefined} onClick={() => void save()}>
              {saving
                ? importFlow.saving
                : chosen.length > 1
                  ? fill(importFlow.importMonths, { count: chosenLines.length, months: chosen.length })
                  : chosenLines.length > 0
                    ? fill(importFlow.importRows, { count: chosenLines.length })
                    : importFlow.importButton}
            </Button>
          </div>
        </section>
      </div>
      <aside className="flex flex-col gap-4">
        <section className="flex flex-col gap-2 rounded-xl border bg-card p-5" data-slot="before-you-upload">
          <h2 className="text-base font-semibold">{importFlow.before}</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
            <li>{importFlow.rule1}</li>
            <li>{importFlow.rule2}</li>
            <li>{importFlow.rule3}</li>
          </ul>
        </section>
      </aside>
    </div>
  );
}
