"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { AlertTriangleIcon, CheckCircle2Icon, DownloadIcon, FileSpreadsheetIcon } from "lucide-react";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { PendingButton } from "@/components/shared/pending-button";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ItemImportResult, ItemImportRow } from "@/lib/api/items";
import { orderBranches } from "@/lib/branch-helpers";
import { fill } from "@/lib/fill";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { importItemsAction, readImportFileAction } from "./actions";
import { answers, importPage as t, labels } from "./content";
import type { ImportSheet } from "./import-file";
import {
  DEFAULT_CATEGORY,
  DEFAULT_UNIT,
  IMPORT_FIELDS,
  checkRows,
  guessColumns,
  importable,
  pickSheet,
  templateCsv,
  type CheckedRow,
  type ColumnMap,
  type ImportField,
  type RowStatus,
} from "./import-rows";
import { useItemRows } from "./item-rows-provider";

const BATCH = 200;
const PAGE = 25;

const FIELD_LABELS: Record<ImportField, string> = {
  name: t.fieldName,
  sku: t.fieldSku,
  category: t.fieldCategory,
  unit: t.fieldUnit,
  cost: t.fieldCost,
  selling: t.fieldSelling,
  opening: t.fieldOpening,
  minimum: t.fieldMinimum,
  currency: t.fieldCurrency,
};

const STATUS: Record<RowStatus, { label: string; tone: StatusTone }> = {
  ready: { label: t.statusReady, tone: "success" },
  suspicious: { label: t.statusSuspicious, tone: "warning" },
  duplicate: { label: t.statusDuplicate, tone: "neutral" },
  invalid: { label: t.statusInvalid, tone: "danger" },
};

const NOTES = {
  nameMissing: t.noteNameMissing,
  nameLong: t.noteNameLong,
  skuLong: t.noteSkuLong,
  categoryLong: t.noteCategoryLong,
  unitLong: t.noteUnitLong,
  moneyRange: t.noteMoneyRange,
  quantityRange: t.noteQuantityRange,
  sellingMissing: t.noteSellingMissing,
  sellingBad: t.noteSellingBad,
  sellingNegative: t.noteSellingNegative,
  costMissing: t.noteCostMissing,
  costBad: t.noteCostBad,
  costNegative: t.noteCostNegative,
  openingBad: t.noteOpeningBad,
  minimumBad: t.noteMinimumBad,
  notUsd: t.noteNotUsd,
  duplicateExisting: t.noteDuplicateExisting,
  duplicateFile: t.noteDuplicateFile,
  suspicious: t.noteSuspicious,
};

const FILE_ERRORS: Record<string, string> = {
  no_file: t.errNoFile,
  too_large: t.errTooLarge,
  unsupported: t.errUnsupported,
  unreadable: t.errUnreadable,
  too_many_rows: t.errTooManyRows,
};

type Step = "upload" | "review" | "confirm" | "done";
type Loaded = { fileName: string; sheets: ImportSheet[]; sheet: number; map: ColumnMap };
type Outcome = { created: number; failed: { row: CheckedRow; reason: string }[]; branchName: string | null; stopped: string | null };

export function ImportItems() {
  const { rows: itemRows, reload } = useItemRows();
  const { rows: people } = useBusinessRows();
  const branches = useMemo(() => orderBranches(people.branches.filter((b) => b.is_active)), [people.branches]);
  const existingSkus = useMemo(
    () => new Set(itemRows.items.map((item) => item.sku?.trim().toLowerCase()).filter((sku): sku is string => !!sku)),
    [itemRows.items],
  );
  const existingCategories = useMemo(() => new Set(itemRows.item_categories.map((c) => c.item_category_name.trim().toLowerCase())), [itemRows.item_categories]);
  const existingUnits = useMemo(() => new Set(itemRows.units.map((u) => u.unit_name.trim().toLowerCase())), [itemRows.units]);

  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [branchId, setBranchId] = useState<string>(() => branches.find((b) => b.is_main_branch)?.branch_id ?? branches[0]?.branch_id ?? "");
  const [left, setLeft] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<"all" | "attention">("all");
  const [page, setPage] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const sheet = loaded ? loaded.sheets[loaded.sheet] : null;
  const checked = useMemo(
    () => (loaded && sheet ? checkRows(sheet.rows.slice(1), loaded.map, existingSkus, NOTES) : []),
    [loaded, sheet, existingSkus],
  );
  const toImport = checked.filter((row) => importable(row) && !left.has(row.row));
  const needsStock = toImport.some((row) => row.opening > 0);
  const newCategories = new Set(toImport.map((r) => r.category).filter((c) => !existingCategories.has(c.toLowerCase())));
  const newUnits = new Set(toImport.map((r) => r.unit).filter((u) => !existingUnits.has(u.toLowerCase())));
  const counts = checked.reduce<Record<RowStatus, number>>(
    (acc, row) => ({ ...acc, [row.status]: acc[row.status] + 1 }),
    { ready: 0, suspicious: 0, duplicate: 0, invalid: 0 },
  );
  const shown = filter === "all" ? checked : checked.filter((row) => row.status !== "ready");
  const pageRows = shown.slice(page * PAGE, page * PAGE + PAGE);

  async function read() {
    if (!file) {
      setFileError(t.errNoFile);
      return;
    }
    setReading(true);
    setFileError(null);
    const form = new FormData();
    form.set("file", file);
    const result = await readImportFileAction(form).catch(() => null);
    setReading(false);
    if (!result || !result.ok) {
      setFileError(FILE_ERRORS[result?.code ?? "unreadable"] ?? t.errUnreadable);
      return;
    }
    const index = pickSheet(result.data.sheets);
    const chosen = result.data.sheets[index];
    if (!chosen || chosen.rows.length < 2) {
      setFileError(t.errEmpty);
      return;
    }
    setLoaded({ fileName: result.data.file_name, sheets: result.data.sheets, sheet: index, map: guessColumns(chosen.rows[0]) });
    setLeft(new Set());
    setPage(0);
    setFilter("all");
    setStep("review");
  }

  function chooseSheet(index: number) {
    if (!loaded) return;
    setLoaded({ ...loaded, sheet: index, map: guessColumns(loaded.sheets[index].rows[0] ?? []) });
    setLeft(new Set());
    setPage(0);
  }

  function toRequest(row: CheckedRow): ItemImportRow {
    return {
      row_ref: String(row.row),
      item_name: row.name,
      sku: row.sku || null,
      item_category_name: row.category,
      unit_name: row.unit,
      minimum_stock: row.minimum,
      allows_decimals: row.allowsDecimals,
      cost_price: row.cost ?? 0,
      selling_price: row.selling ?? 0,
      opening_stocks: row.opening > 0 && branchId ? [{ branch_id: branchId, quantity: row.opening }] : [],
    };
  }

  async function runImport() {
    const rows = toImport;
    const byRef = new Map(rows.map((row) => [String(row.row), row]));
    let created = 0;
    const failed: Outcome["failed"] = [];
    let stopped: string | null = null;
    setProgress({ done: 0, total: rows.length });
    for (let start = 0; start < rows.length; start += BATCH) {
      const batch = rows.slice(start, start + BATCH);
      const result = await importItemsAction(batch.map(toRequest)).catch(() => null);
      if (!result || !result.ok) {
        stopped = result?.message ?? answers.loadFailed;
        break;
      }
      const answer: ItemImportResult = result.data;
      created += answer.created.length + answer.linked.length;
      for (const f of answer.failed) {
        const row = byRef.get(f.row_ref);
        if (row) failed.push({ row, reason: f.reason });
      }
      setProgress({ done: Math.min(start + BATCH, rows.length), total: rows.length });
    }
    const branchName = needsStock ? (branches.find((b) => b.branch_id === branchId)?.branch_name ?? null) : null;
    setOutcome({ created, failed, branchName, stopped });
    setProgress(null);
    setStep("done");
    void reload();
  }

  function downloadTemplate() {
    const header = [t.fieldName, t.fieldSku, t.fieldCategory, t.fieldUnit, t.fieldCost, t.fieldSelling, t.fieldOpening, t.fieldMinimum];
    const csv = templateCsv(header, ["Angkor Beer can 330ml", "8851234567890", "Drinks", "Can", "0.55", "0.80", "48", "12"]);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = t.template;
    a.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    setStep("upload");
    setFile(null);
    setLoaded(null);
    setOutcome(null);
    setFileError(null);
    if (input.current) input.current.value = "";
  }

  const stepIndex = { upload: 0, review: 1, confirm: 2, done: 2 }[step];

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <Breadcrumb aria-label={labels.breadcrumb}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/items" className="inline-flex h-10 items-center" />}>{labels.backToItems}</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>{t.title}</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div>
        <h1 className="text-2xl font-semibold">{t.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      <ol aria-label={t.steps} className="flex flex-wrap gap-2 text-sm">
        {[t.stepUpload, t.stepReview, t.stepConfirm].map((label, i) => (
          <li
            key={label}
            aria-current={i === stepIndex ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-full border px-3 py-1",
              i === stepIndex ? "border-primary bg-primary/10 font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            <span aria-hidden className="tabular-nums">{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {step === "upload" && (
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5" aria-labelledby="import-upload">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="import-upload" className="text-base font-semibold">{t.uploadTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.fileHelp}</p>
            </div>
            <Button type="button" variant="outline" className="h-10" onClick={downloadTemplate}>
              <DownloadIcon aria-hidden />
              {t.downloadTemplate}
            </Button>
          </div>
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center hover:bg-muted/40",
              fileError && "border-destructive",
            )}
          >
            <FileSpreadsheetIcon aria-hidden className="size-8 text-muted-foreground" />
            <span className="text-sm font-medium">{file ? fill(t.fileChosen, { file: file.name }) : t.chooseFile}</span>
            <input
              ref={input}
              type="file"
              className="sr-only"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              aria-describedby={fileError ? "import-file-error" : undefined}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setFileError(null);
              }}
            />
          </label>
          {fileError && (
            <p id="import-file-error" role="alert" className="text-sm text-destructive">{fileError}</p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Link href="/items" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>{t.fixCancel}</Link>
            <PendingButton type="button" pending={reading} pendingLabel={t.reading} onClick={read} disabled={!file}>
              {t.continue}
            </PendingButton>
          </div>
        </section>
      )}

      {step === "review" && loaded && sheet && (
        <>
          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="import-columns">
            <div>
              <h2 id="import-columns" className="text-base font-semibold">{t.columnsTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {loaded.fileName} · {t.columnsText}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {loaded.sheets.length > 1 && (
                <Choice
                  label={t.sheet}
                  value={String(loaded.sheet)}
                  options={loaded.sheets.map((s, i) => ({ value: String(i), label: `${s.name} (${Math.max(0, s.rows.length - 1)})` }))}
                  onChange={(v) => chooseSheet(Number(v))}
                />
              )}
              {IMPORT_FIELDS.map((field) => (
                <Choice
                  key={field}
                  label={FIELD_LABELS[field]}
                  value={String(loaded.map[field])}
                  options={[
                    { value: "-1", label: t.notInFile },
                    ...(sheet.rows[0] ?? []).map((h, i) => ({ value: String(i), label: h || `#${i + 1}` })),
                  ]}
                  onChange={(v) => {
                    setLoaded({ ...loaded, map: { ...loaded.map, [field]: Number(v) } });
                    setPage(0);
                  }}
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{fill(t.defaultsText, { unit: DEFAULT_UNIT, category: DEFAULT_CATEGORY })}</p>
          </section>

          <section className="flex flex-col gap-4 rounded-xl border bg-card p-5" aria-labelledby="import-review">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="import-review" className="text-base font-semibold">{t.reviewTitle}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {fill(t.reviewCounts, { count: checked.length })} · {t.statusReady} {counts.ready} · {t.statusSuspicious} {counts.suspicious} ·{" "}
                  {t.statusDuplicate} {counts.duplicate} · {t.statusInvalid} {counts.invalid}
                </p>
              </div>
              <div role="group" className="flex gap-1">
                {(["all", "attention"] as const).map((f) => (
                  <Button
                    key={f}
                    type="button"
                    variant={filter === f ? "default" : "outline"}
                    className="h-9"
                    aria-pressed={filter === f}
                    onClick={() => {
                      setFilter(f);
                      setPage(0);
                    }}
                  >
                    {f === "all" ? t.filterAll : t.filterAttention}
                  </Button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label={t.includeAll}
                        checked={left.size === 0}
                        indeterminate={left.size > 0 && toImport.length > 0}
                        onCheckedChange={(on) => setLeft(on ? new Set() : new Set(checked.filter(importable).map((r) => r.row)))}
                      />
                    </TableHead>
                    <TableHead>{t.columnRow}</TableHead>
                    <TableHead>{t.columnName}</TableHead>
                    <TableHead>{t.columnSku}</TableHead>
                    <TableHead>{t.columnCategory}</TableHead>
                    <TableHead>{t.columnUnit}</TableHead>
                    <TableHead className="text-right">{t.columnCost}</TableHead>
                    <TableHead className="text-right">{t.columnPrice}</TableHead>
                    <TableHead className="text-right">{t.columnOpening}</TableHead>
                    <TableHead>{t.columnStatus}</TableHead>
                    <TableHead>{t.columnNote}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((row) => (
                    <TableRow key={row.row} className={cn(!importable(row) && "text-muted-foreground")}>
                      <TableCell>
                        {importable(row) && (
                          <Checkbox
                            aria-label={fill(t.include, { row: row.row })}
                            checked={!left.has(row.row)}
                            onCheckedChange={(on) =>
                              setLeft((cur) => {
                                const next = new Set(cur);
                                if (on) next.delete(row.row);
                                else next.add(row.row);
                                return next;
                              })
                            }
                          />
                        )}
                      </TableCell>
                      <TableCell className="tabular-nums">{row.row}</TableCell>
                      <TableCell className="max-w-64 truncate" title={row.name}>{row.name || "—"}</TableCell>
                      <TableCell className="max-w-40 truncate font-mono text-xs" title={row.sku}>{row.sku || "—"}</TableCell>
                      <TableCell className="max-w-48 truncate" title={row.category}>{row.category}</TableCell>
                      <TableCell>{row.unit}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.cost === null ? "—" : formatMoney(row.cost)}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.selling === null ? "—" : formatMoney(row.selling)}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.opening || "—"}</TableCell>
                      <TableCell><StatusBadge tone={STATUS[row.status].tone}>{STATUS[row.status].label}</StatusBadge></TableCell>
                      <TableCell className="min-w-48 text-xs">{row.notes.join(" ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                {fill(t.pageRange, { from: shown.length ? page * PAGE + 1 : 0, to: Math.min(shown.length, page * PAGE + PAGE), total: shown.length })}
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-9" disabled={page === 0} onClick={() => setPage(page - 1)}>{t.previous}</Button>
                <Button type="button" variant="outline" className="h-9" disabled={(page + 1) * PAGE >= shown.length} onClick={() => setPage(page + 1)}>{t.next}</Button>
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {toImport.length ? fill(t.rowsAccepted, { count: toImport.length }) : t.noRowsAccepted}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-10" onClick={reset}>{t.back}</Button>
              <Button type="button" className="h-10" disabled={!toImport.length || loaded.map.name < 0} onClick={() => setStep("confirm")}>
                {t.continue}
              </Button>
            </div>
          </div>
        </>
      )}

      {step === "confirm" && (
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5" aria-labelledby="import-confirm">
          <div>
            <h2 id="import-confirm" className="text-base font-semibold">{t.confirmTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t.confirmText}</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Figure label={t.newItems} value={toImport.length} />
            <Figure label={t.newCategories} value={newCategories.size} />
            <Figure label={t.newUnits} value={newUnits.size} />
            <Figure label={t.openingMovements} value={toImport.filter((r) => r.opening > 0).length} />
          </dl>
          {counts.duplicate + counts.invalid + left.size > 0 && (
            <p className="text-sm text-muted-foreground">{fill(t.skipped, { count: counts.duplicate + counts.invalid + left.size })}</p>
          )}
          {needsStock ? (
            <div className="max-w-sm">
              <Choice
                label={t.branch}
                value={branchId}
                options={branches.map((b) => ({ value: b.branch_id, label: b.branch_name }))}
                onChange={setBranchId}
                hint={t.branchHint}
              />
              {!branchId && <p className="mt-1 text-sm text-destructive">{t.branchRequired}</p>}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t.noOpening}</p>
          )}
          {progress && (
            <Progress value={progress.total ? (progress.done / progress.total) * 100 : 0} aria-label={fill(t.importing, progress)}>
              <span className="text-sm">{fill(t.importing, progress)}</span>
            </Progress>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="h-10" disabled={!!progress} onClick={() => setStep("review")}>{t.back}</Button>
            <PendingButton
              type="button"
              pending={!!progress}
              pendingLabel={progress ? fill(t.importing, progress) : undefined}
              disabled={needsStock && !branchId}
              onClick={runImport}
            >
              {fill(t.confirm, { count: toImport.length })}
            </PendingButton>
          </div>
        </section>
      )}

      {step === "done" && outcome && (
        <section className="flex flex-col gap-5 rounded-xl border bg-card p-5" aria-labelledby="import-done">
          <div className="flex items-start gap-3">
            <CheckCircle2Icon aria-hidden className="mt-0.5 size-6 text-success" />
            <div>
              <h2 id="import-done" className="text-base font-semibold">{t.completeTitle}</h2>
              <p className="mt-1 text-sm">{fill(t.created, { count: outcome.created })}</p>
              {outcome.branchName && outcome.created > 0 && (
                <p className="text-sm text-muted-foreground">{fill(t.createdBranch, { branch_name: outcome.branchName })}</p>
              )}
            </div>
          </div>
          {outcome.stopped && (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertDescription>{fill(t.stopped, { message: outcome.stopped })}</AlertDescription>
            </Alert>
          )}
          {outcome.failed.length > 0 && (
            <div className="flex flex-col gap-2">
              <AlertTitle className="text-sm font-semibold">{fill(t.failedTitle, { count: outcome.failed.length })}</AlertTitle>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t.columnRow}</TableHead>
                      <TableHead>{t.columnName}</TableHead>
                      <TableHead>{t.columnSku}</TableHead>
                      <TableHead>{t.columnReason}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {outcome.failed.map(({ row, reason }) => (
                      <TableRow key={row.row}>
                        <TableCell className="tabular-nums">{row.row}</TableCell>
                        <TableCell>{row.name}</TableCell>
                        <TableCell className="font-mono text-xs">{row.sku || "—"}</TableCell>
                        <TableCell className="text-sm">{reason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="h-10" onClick={reset}>{t.importAgain}</Button>
            <Link href="/items" className={cn(buttonVariants(), "h-10 px-4")}>{t.viewItems}</Link>
          </div>
        </section>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hint?: string;
}) {
  const items = useMemo(() => options, [options]);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <Select value={value} items={items} onValueChange={(next) => onChange(String(next ?? ""))}>
        <SelectTrigger className="h-10 w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="h-10">
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
