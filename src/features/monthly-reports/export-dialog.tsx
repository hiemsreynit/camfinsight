"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { downloadAiMonthlyReportPdfAction, renderAiMonthlyReportPdfAction } from "./actions";
import { dialog as d, exportDialog as t, fill } from "./content";

import { monthName, monthYear } from "./figures";
import { pdfFileName } from "./file-name";
import { layoutDocument, type PdfCurrency, type PdfSections } from "./pdf/document";
import { ALL_SECTIONS, buildPdfModel } from "./pdf/model";
import { PdfPreview } from "./pdf/preview";
import { buildPdf } from "./pdf/writer";
import type { Version } from "./report-rows";
import { scopeName } from "./report-data";
import { ALL_SCOPE } from "./types";
import type { Reports } from "./use-reports";

const REBUILD_MS = 300;

type Choices = { sections: PdfSections; amounts: PdfCurrency };

const SECTION_ROWS: { key: keyof PdfSections; label: string }[] = [
  { key: "summary", label: t.summary },
  { key: "charts", label: t.charts },
  { key: "cash", label: t.cash },
  { key: "receivables", label: t.receivables },
  { key: "insights", label: t.insights },
];

export const sizeText = (length: number) => (length < 1024 * 1024 ? `${Math.max(1, Math.round(length / 1024))} KB` : `${(length / (1024 * 1024)).toFixed(1)} MB`);

export function ExportDialog({ reports, target, onClose }: { reports: Reports; target: Version | null; onClose: () => void }) {
  const { currency, rate, business, ownerName, scope } = reports;
  const open = target !== null;
  const initial = (): Choices => ({ sections: ALL_SECTIONS, amounts: currency });
  const [choices, setChoices] = useState<Choices>(initial);
  const [settled, setSettled] = useState<Choices>(initial);
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const pressed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // A new opening starts from every section and the page's currency (derived state, reset when the target changes)
  const [seen, setSeen] = useState<Version | null>(target);
  if (target !== seen) {
    setSeen(target);
    if (target !== null) {
      const fresh = initial();
      setChoices(fresh);
      setSettled(fresh);
      setPage(0);
      setError(null);
      setSaving(false);
    }
  }
  // A new target is a fresh press
  useEffect(() => {
    pressed.current = false;
  }, [target]);

  function change(next: Choices) {
    setChoices(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSettled(next);
      setPage(0);
    }, REBUILD_MS);
  }

  const built = useMemo(() => {
    if (target === null) return null;
    try {
      const model = buildPdfModel({ business: business.business_name, rate, ownerName, version: target, currency: settled.amounts, sections: settled.sections, locked: scope.locked });
      const pages = layoutDocument(model);
      return { ok: true as const, pages, bytes: buildPdf(pages, model.title) };
    } catch {
      return { ok: false as const };
    }
  }, [target, business.business_name, rate, ownerName, settled, scope.locked]);

  if (target === null || built === null) {
    return <AppDialog open={false} onOpenChange={() => undefined} closeLabel={d.close} title={t.title} footer={null} />;
  }

  const pending = choices !== settled;
  const branch = target.scope === ALL_SCOPE ? null : scopeName(target.scope);
  const fileName = pdfFileName(business.business_name, branch, target.month);
  const pageCount = built.ok ? built.pages.length : 0;
  const incomplete = target.status === "INCOMPLETE";

  async function save() {
    if (pressed.current || pending || !built?.ok) return;
    pressed.current = true;
    setSaving(true);
    try {
      let pdfBytes: Uint8Array = built.bytes;
      if (target?.ai_report_id) {
        const b64 = await downloadAiMonthlyReportPdfAction(target.ai_report_id);
        if (b64) {
          pdfBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        }
      } else if (target?.markdown) {
        const b64 = await renderAiMonthlyReportPdfAction({
          full_narrative_markdown: target.markdown,
          report_id: target.ai_report_id ?? null,
          period: target.month,
        });
        if (b64) {
          pdfBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        }
      }
      const url = URL.createObjectURL(new Blob([pdfBytes as BlobPart], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
      notify({ title: t.saved, text: fill(t.savedText, { file_name: fileName, pages: built.pages.length, size: sizeText(pdfBytes.length) }) });
    } catch {
      pressed.current = false;
      setSaving(false);
      setError(t.failed);
    }
  }

  return (
    <AppDialog
      icon={<DownloadIcon />}
      open={open}
      onOpenChange={(next) => (next ? undefined : onClose())}
      pending={saving}
      closeLabel={d.close}
      className="sm:max-w-3xl"
      title={t.title}
      description={`${scopeName(target.scope)} · ${monthName(target.month)} ${monthYear(target.month)}`}
      footer={
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p data-slot="export-footer" className="min-w-0 text-sm text-muted-foreground">
            <span data-slot="export-file-name" className="font-medium text-foreground">{fileName}</span> · {t.a4} · <span data-slot="export-pages">{pageCount === 1 ? "1 page" : fill(t.pages, { count: pageCount })}</span>
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" className="h-10 px-4" disabled={saving} onClick={onClose}>
              {t.cancel}
            </Button>
            <Button type="button" className="h-10 px-4" disabled={saving || pending || !built.ok} onClick={save}>
              <DownloadIcon aria-hidden="true" />
              {t.export}
            </Button>
          </div>
        </div>
      }
    >
      <div data-slot="export-dialog" className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-5">
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-sm font-medium">{t.sections}</legend>
            {SECTION_ROWS.map((row) => (
              <label key={row.key} className="flex min-h-10 items-center gap-3 text-sm">
                <Checkbox aria-label={row.label} checked={choices.sections[row.key]} onCheckedChange={(checked) => change({ ...choices, sections: { ...choices.sections, [row.key]: checked === true } })} />
                {row.label}
              </label>
            ))}
            <div className="flex flex-col gap-0.5">
              <label className="flex min-h-10 items-center gap-3 text-sm">
                <Checkbox aria-label={t.completeness} checked disabled />
                {t.completeness}
              </label>
              <p data-slot="completeness-locked" className="pl-7 text-xs text-muted-foreground">
                {incomplete ? t.lockedIncomplete : t.lockedComplete}
              </p>
            </div>
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">{t.amounts}</legend>
            <RadioGroup value={choices.amounts} onValueChange={(next) => change({ ...choices, amounts: next as PdfCurrency })} className="flex flex-row gap-4">
              {([["USD", t.usd], ["KHR", t.khr], ["Both", t.both]] as const).map(([value, label]) => (
                <label key={value} className="flex min-h-10 items-center gap-2 text-sm">
                  <RadioGroupItem value={value} aria-label={label} />
                  {label}
                </label>
              ))}
            </RadioGroup>
            <p className="text-xs text-muted-foreground">{fill(t.khrNote, { exchange_rate: rate.toLocaleString("en-US") })}</p>
          </fieldset>
          {error ? (
            <p role="alert" data-slot="export-error" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col items-center gap-2">
          {built.ok ? (
            pending ? (
              <Skeleton aria-busy="true" className="max-w-full rounded" style={{ width: 340, height: Math.round((340 * 841.89) / 595.28) }} />
            ) : (
              <PdfPreview page={built.pages[Math.min(page, pageCount - 1)]} label={fill(t.page, { n: Math.min(page, pageCount - 1) + 1, pages: pageCount })} />
            )
          ) : (
            <p role="alert" className="text-sm text-destructive">
              {t.failed}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" className="size-10" aria-label={t.previous} disabled={pending || page <= 0} onClick={() => setPage(page - 1)}>
              <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <span data-slot="export-page" className="min-w-16 text-center text-sm tabular-nums">
              {built.ok && !pending ? fill(t.page, { n: Math.min(page, pageCount - 1) + 1, pages: pageCount }) : "—"}
            </span>
            <Button type="button" variant="outline" size="icon" className="size-10" aria-label={t.next} disabled={pending || page >= pageCount - 1} onClick={() => setPage(page + 1)}>
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </AppDialog>
  );
}
