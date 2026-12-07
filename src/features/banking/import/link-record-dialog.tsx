"use client";

import { LinkIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { formatMoney } from "@/lib/money";
import type { TransactionCategory } from "@/lib/types/banking";
import type { Currency } from "@/lib/types/financial-accounts";
import { SelectField } from "../banking-ui";
import { common, fill, flow, importFlow, m } from "../content";
import { getLinkableRecords, type LineDto, type LinkableRecord } from "../banking-service";
import { useBankingRead } from "../use-banking-api";
import { PendingButton } from "@/components/shared/pending-button";

export function LinkRecordDialog({ line, account_id, currency, categories, pending, onClose, onLink, onCreate }: { line: LineDto | null; account_id: string; currency: Currency; categories: TransactionCategory[]; pending: boolean; onClose: () => void; onLink: (record: LinkableRecord, category_id: string | null) => void; onCreate: (category_id: string | null) => void }) {
  return (
    <AppDialog
      icon={<LinkIcon />}
      open={line !== null}
      onOpenChange={(open) => !open && onClose()}
      pending={pending}
      closeLabel={common.close}
      title={importFlow.linkTitle}
      description={line ? fill(common.descriptionAmount, { description: line.description, amount: formatMoney(line.amount, currency) }) : importFlow.linkText}
      footer={null}
      className="sm:max-w-lg"
    >
      {line ? <LinkBody key={line.statement_line_id} line={line} account_id={account_id} currency={currency} categories={categories} pending={pending} onClose={onClose} onLink={onLink} onCreate={onCreate} /> : null}
    </AppDialog>
  );
}

function LinkBody({ line, account_id, currency, categories, pending, onClose, onLink, onCreate }: { line: LineDto; account_id: string; currency: Currency; categories: TransactionCategory[]; pending: boolean; onClose: () => void; onLink: (record: LinkableRecord, category_id: string | null) => void; onCreate: (category_id: string | null) => void }) {
  const read = useBankingRead((env) => getLinkableRecords(env, account_id, { amount: line.amount, date: line.line_date, statement_line_id: line.statement_line_id }));
  const records = read.result?.body.data ?? [];
  const [chosen, setChosen] = useState<string>("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const needsCategory = line.transaction_category_id === null;
  const check = () => {
    if (needsCategory && category === "") {
      setError(m.M70);
      return false;
    }
    return true;
  };
  return (
    <div className="flex flex-col gap-4">
      {needsCategory ? (
        <SelectField field="transaction_category_id" label={flow.categoryLabel} placeholder={importFlow.chooseCategory} value={category} options={categories.map((c) => ({ value: c.transaction_category_id, label: c.category_name }))} error={error ?? undefined} disabled={pending} onChange={(next) => {
          setCategory(next);
          setError(null);
        }} />
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{flow.recordsLegend}</legend>
        {records.length === 0 ? <p className="text-sm text-muted-foreground">{importFlow.linkNone}</p> : null}
        <RadioGroup value={chosen} onValueChange={(next) => setChosen(String(next))} className="flex flex-col gap-2">
          {records.map((record) => (
            <label key={record.matched_record_id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm">
              <RadioGroupItem value={record.matched_record_id} aria-label={record.label} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{record.label}</span>
                <span className="font-numeric text-xs whitespace-nowrap tabular-nums text-muted-foreground">{formatMoney(record.amount, currency)}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </fieldset>
      <div className="-mx-5 -mb-5 flex flex-wrap justify-end gap-2 border-t p-5" data-slot="dialog-footer">
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
          {common.cancel}
        </Button>
        <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={() => check() && onCreate(needsCategory ? category : null)}>
          {flow.createRecord}
        </Button>
        <PendingButton compact type="button" pending={pending} disabled={chosen === ""} onClick={() => {
          const record = records.find((r) => r.matched_record_id === chosen);
          if (record && check()) onLink(record, needsCategory ? category : null);
        }}>
          {flow.linkSelected}
        </PendingButton>
      </div>
    </div>
  );
}
