"use client";

import { CircleCheckIcon, PencilLineIcon } from "lucide-react";
import { useState } from "react";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { effectOn } from "@/lib/finance-figures";
import { formatDay, formatDayMonth } from "@/lib/format";
import type { FinancialAccount } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { ChoiceField } from "./choice-field";
import { fill, labels, receiptForm, review, workspace } from "./content";
import { signed } from "./line-table";
import { LIMITS } from "./rules";
import { lineAction, lineRequest } from "./financial-service";
import { useLineCall } from "./use-line-call";
import { useViewer } from "./use-viewer";

const day = (value: string) => formatDayMonth(`${value}T12:00:00+07:00`);

export function CorrectionDialog({ reconciliation_id, line, account, onClose }: { reconciliation_id: string; line: StatementLine; account: FinancialAccount; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const viewer = useViewer(null);
  const call = useLineCall();
  const [category, setCategory] = useState("");
  const [branch, setBranch] = useState("");
  const [touched, setTouched] = useState(false);
  const pending = call.isPending("correct");
  const record = rows.transactions.find((t) => t.transaction_id === (line.suggested_transaction_id ?? line.transaction_id));
  const recordAmount = record ? effectOn(record, account.currency) : 0;
  const difference = line.amount - recordAmount;
  const type = difference >= 0 ? "INCOME" : "EXPENSE";
  const options = rows.categories.filter((row) => row.is_active && !row.is_system && row.category_type === type).map((row) => ({ value: row.category_id, label: row.category_name }));
  const needsBranch = account.is_business_wide;

  const submit = () => {
    setTouched(true);
    if (category === "" || (needsBranch && branch === "")) return;
    call.run("correct", (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, "correct", lineRequest(caller, line, { category_id: category, branch_id: needsBranch ? branch : account.branch_id })), {
      onOk: () => {
        notify({ title: review.resolved.title, text: review.resolved.text });
        onClose();
      },
    });
  };

  return (
    <AppDialog
      icon={<PencilLineIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={review.correction.title}
      description={fill(review.correction.sub, { line: line.description, amount: signed(difference, account.currency) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={submit}>
            {review.correction.action}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted-foreground">{review.correctionRows.bank}</dt>
          <dd className="font-numeric tabular-nums">{signed(line.amount, account.currency)} · {day(line.line_date)}</dd>
          <dt className="text-muted-foreground">{review.correctionRows.record}</dt>
          <dd className="font-numeric tabular-nums wrap-anywhere">{record ? `${signed(recordAmount, account.currency)} · ${record.reference_number ?? record.description ?? ""}` : workspace.noRecord}</dd>
          <dt className="text-muted-foreground">{review.correctionRows.correction}</dt>
          <dd className="font-numeric tabular-nums wrap-anywhere">{signed(difference, account.currency)} · {account.account_name}</dd>
        </dl>
        <ChoiceField field="category_id" label={workspace.postFields.category} placeholder={workspace.postFields.chooseCategory} value={category} options={options} error={touched && category === "" ? workspace.postFields.categoryRequired : undefined} onChange={setCategory} />
        {needsBranch ? (
          <ChoiceField
            field="branch_id"
            label={workspace.postFields.branch}
            placeholder={workspace.postFields.chooseBranch}
            value={branch}
            options={viewer.branches.filter((row) => row.is_active).map((row) => ({ value: row.branch_id, label: row.branch_name }))}
            hint={fill(receiptForm.pickBranch.text, { account: account.account_name })}
            error={touched && branch === "" ? receiptForm.pickBranch.title : undefined}
            onChange={setBranch}
          />
        ) : null}
        <p className="text-sm text-muted-foreground">{review.correction.text}</p>
      </div>
    </AppDialog>
  );
}

export function AcceptDialog({ reconciliation_id, line, account, onClose }: { reconciliation_id: string; line: StatementLine; account: FinancialAccount; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const call = useLineCall();
  const [note, setNote] = useState("");
  const trimmed = note.trim();
  const pending = call.isPending("accept");
  const tooLong = trimmed.length > LIMITS.note;
  const record = rows.transactions.find((t) => t.transaction_id === (line.suggested_transaction_id ?? line.transaction_id));

  const submit = () =>
    call.run("accept", (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, "accept", lineRequest(caller, line, { accept_note: trimmed })), {
      onOk: () => {
        notify({ title: review.resolved.title, text: review.resolved.text });
        onClose();
      },
    });

  return (
    <AppDialog
      icon={<CircleCheckIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={review.accept.title}
      description={`${line.description} · ${formatDay(line.line_date)} · ${signed(line.amount, account.currency)}${record ? ` · ${signed(effectOn(record, account.currency), account.currency)}` : ""}`}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={trimmed === "" || tooLong} onClick={submit}>
            {review.acceptConfirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="accept_note" className="text-sm font-medium">
          {review.accept.label}
          <span aria-hidden="true" className="ml-1 text-destructive">*</span>
        </label>
        <Textarea id="accept_note" name="accept_note" value={note} aria-invalid={tooLong || undefined} onChange={(event) => setNote(event.target.value)} />
        <p className={tooLong ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{tooLong ? workspace.tooLong : review.accept.helper}</p>
      </div>
    </AppDialog>
  );
}
