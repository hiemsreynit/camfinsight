"use client";

import { useState } from "react";
import { FlagIcon, PencilIcon } from "lucide-react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { effectOn } from "@/lib/finance-figures";
import { businessUserName } from "@/lib/business-rows";
import { formatDateTime, formatDayMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Currency } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { fill, labels, workspace } from "./content";
import { LIMITS } from "./rules";
import { lineAction, lineRequest } from "./financial-service";
import { signed } from "./line-table";
import { useLineCall } from "./use-line-call";
import { useViewer } from "./use-viewer";

const subtitle = (line: StatementLine, currency: Currency) => fill(workspace.excludeDialog.sub, { line: line.description, date: formatDay(line.line_date), amount: signed(line.amount, currency) });
const formatDay = (day: string) => formatDayMonth(`${day}T12:00:00+07:00`);

export function FlagDialog({ reconciliation_id, line, currency, onClose }: { reconciliation_id: string; line: StatementLine; currency: Currency; onClose: () => void }) {
  const call = useLineCall();
  const viewer = useViewer(null);
  const { rows: businessRows } = useBusinessRows();
  const [note, setNote] = useState(line.flag_note ?? "");
  const trimmed = note.trim();
  const editing = line.match_status === "DISCREPANCY";
  const pending = call.isPending("flag");
  const tooLong = trimmed.length > LIMITS.note;
  const helper = viewer.scope.locked ? fill(workspace.flagDialog.helperManager, { owner: businessUserName(businessRows, businessRows.owner.user_id) }) : workspace.flagDialog.helper;

  const submit = () =>
    call.run("flag", (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, "flag", lineRequest(caller, line, { flag_note: trimmed })), { onOk: onClose });

  return (
    <AppDialog
      icon={<FlagIcon />}
      iconTone="warning"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={workspace.flagDialog.title}
      description={subtitle(line, currency)}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={trimmed === "" || tooLong} onClick={submit}>
            <FlagIcon aria-hidden="true" />
            {workspace.flagConfirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="flag_note" className="text-sm font-medium">
          {workspace.flagDialog.label}
          <span aria-hidden="true" className="ml-1 text-destructive">*</span>
        </label>
        <Textarea id="flag_note" name="flag_note" value={note} aria-invalid={tooLong || undefined} onChange={(event) => setNote(event.target.value)} />
        <p className={tooLong ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{tooLong ? workspace.tooLong : helper}</p>
        {editing ? null : null}
      </div>
    </AppDialog>
  );
}

export function DiscrepancyDialog({ line, currency, canEdit, onEdit, onClose }: { line: StatementLine; currency: Currency; canEdit: boolean; onEdit: () => void; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const { rows: businessRows } = useBusinessRows();
  const record = rows.transactions.find((t) => t.transaction_id === (line.transaction_id ?? line.suggested_transaction_id));
  const recordAmount = record ? effectOn(record, currency) : 0;
  const by = line.flagged_by ? businessUserName(businessRows, line.flagged_by) : "";
  const at = line.flagged_at ?? line.imported_at;
  const more = Math.abs(line.amount) >= Math.abs(recordAmount);
  const difference = formatMoney(Math.abs(Math.abs(line.amount) - Math.abs(recordAmount)), currency);
  const category = record ? (rows.categories.find((row) => row.category_id === record.category_id)?.category_name ?? labels.dash) : labels.dash;
  return (
    <AppDialog
      icon={<FlagIcon />}
      iconTone="warning"
      open
      onOpenChange={(next) => !next && onClose()}
      closeLabel={labels.close}
      title={fill(workspace.flagDetail.title, { line: line.description })}
      description={fill(workspace.flagDetail.by, { name: by, time: formatDateTime(at) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {workspace.close}
          </Button>
          {canEdit ? (
            <Button type="button" className="h-10 gap-2 px-4" onClick={onEdit}>
              <PencilIcon aria-hidden="true" />
              {workspace.flagDetail.editNote}
            </Button>
          ) : null}
        </>
      }
    >
      <dl className="flex flex-col gap-3 text-sm">
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{workspace.detailRows.bank}</dt>
          <dd className="font-numeric tabular-nums">{fill(workspace.bankValue, { amount: signed(line.amount, currency), date: formatDay(line.line_date) })}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{workspace.detailRows.record}</dt>
          <dd className="font-numeric tabular-nums">{record ? fill(workspace.recordValue, { amount: signed(recordAmount, currency), reference: record.reference_number ?? record.transaction_id, category }) : workspace.noRecord}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{workspace.detailRows.difference}</dt>
          <dd className="font-numeric tabular-nums">{fill(more ? workspace.flagDetail.more : workspace.flagDetail.less, { amount: difference })}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-muted-foreground">{workspace.detailRows.note}</dt>
          <dd data-slot="flag-note" className="whitespace-pre-wrap rounded-md bg-muted p-2 wrap-anywhere">{line.flag_note}</dd>
        </div>
      </dl>
    </AppDialog>
  );
}
