"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { CopyIcon } from "lucide-react";
import { formatDay } from "@/lib/format";
import { Money } from "@/components/shared/money";
import type { Bill } from "@/lib/types/bills";
import type { Currency } from "@/lib/types/financial-accounts";
import { billUpload, labels } from "./content";

export type DuplicateChoice = "mark" | "keep";

export type DuplicateSide = { heading: string; supplier: string; date: string | null; total: number; currency: Currency; detail: string };

export function DuplicatePanel({
  saved,
  upload,
  choice,
  onChoice,
}: {
  saved: DuplicateSide;
  upload: DuplicateSide;
  choice: DuplicateChoice;
  onChoice: (choice: DuplicateChoice) => void;
}) {
  return (
    <section data-slot="duplicate-panel" className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-danger-ink">
          <CopyIcon aria-hidden="true" className="size-3.5 text-destructive" />
          {billUpload.duplicateCard.title}
        </span>
        <p className="text-sm text-muted-foreground">{billUpload.duplicateCard.text}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[saved, upload].map((side) => (
          <div key={side.heading} className="flex flex-col gap-1 rounded-lg border bg-card p-3 text-sm wrap-anywhere">
            <span className="text-xs font-medium text-muted-foreground">{side.heading}</span>
            <span className="font-medium">{side.supplier}</span>
            <span>{side.date ? formatDay(side.date) : labels.dash}</span>
            <Money amount={side.total} currency={side.currency} />
            <span className="text-xs text-muted-foreground">{side.detail}</span>
          </div>
        ))}
      </div>
      <RadioGroup value={choice} onValueChange={(next) => onChoice(next as DuplicateChoice)} aria-label={billUpload.duplicateTitle} className="flex flex-col gap-2">
        {([
          ["mark", billUpload.markDuplicate],
          ["keep", billUpload.notDuplicate],
        ] as const).map(([value, text]) => (
          <label key={value} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
            <Radio.Root value={value} className="flex size-5 shrink-0 items-center justify-center rounded-full border border-input bg-background data-checked:border-primary">
              <Radio.Indicator className="size-2.5 rounded-full bg-primary" />
            </Radio.Root>
            {text}
          </label>
        ))}
      </RadioGroup>
    </section>
  );
}

/** The two sides of a bill saved and a bill being saved */
export function sidesOf(saved: Pick<Bill, "bill_number" | "supplier_name" | "bill_date" | "total_amount" | "currency">, current: { supplier_name: string; bill_date: string | null; total_amount: number; currency: Currency; bill_number: string }, branch_name: string, status_text: string, source: string): { saved: DuplicateSide; upload: DuplicateSide } {
  return {
    saved: { heading: `${billUpload.alreadySavedHeading} · ${saved.bill_number ?? ""}`, supplier: saved.supplier_name, date: saved.bill_date ?? null, total: saved.total_amount, currency: saved.currency, detail: `${saved.bill_number ?? ""} · ${status_text} · ${branch_name}` },
    upload: { heading: billUpload.thisUploadHeading, supplier: current.supplier_name, date: current.bill_date, total: current.total_amount, currency: current.currency, detail: `${current.bill_number} · ${source}` },
  };
}
