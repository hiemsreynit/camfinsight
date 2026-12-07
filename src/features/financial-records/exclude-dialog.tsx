"use client";

import { EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDayMonth } from "@/lib/format";
import type { Currency } from "@/lib/types/financial-accounts";
import type { StatementLine } from "@/lib/types/reconciliations";
import { notify } from "@/components/shared/toaster";
import { fill, labels, workspace } from "./content";
import { signed } from "./line-table";
import { LIMITS } from "./rules";
import { lineAction, lineRequest } from "./financial-service";
import { useLineCall } from "./use-line-call";

export function ExcludeDialog({ reconciliation_id, line, currency, onClose }: { reconciliation_id: string; line: StatementLine; currency: Currency; onClose: () => void }) {
  const call = useLineCall();
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const pending = call.isPending("exclude");
  const tooLong = trimmed.length > LIMITS.note;

  const submit = () =>
    call.run("exclude", (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, "exclude", lineRequest(caller, line, { exclude_reason: trimmed })), {
      onOk: () => {
        notify({ title: workspace.excluded.title, text: fill(workspace.excluded.text, { line: line.description }) });
        onClose();
      },
    });

  return (
    <AppDialog
      icon={<EyeOffIcon />}
      iconTone="warning"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={workspace.excludeDialog.title}
      description={fill(workspace.excludeDialog.sub, { line: line.description, date: formatDayMonth(`${line.line_date}T12:00:00+07:00`), amount: signed(line.amount, currency) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={trimmed === "" || tooLong} onClick={submit}>
            {workspace.excludeLine}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="exclude_reason" className="text-sm font-medium">
          {workspace.excludeDialog.label}
          <span aria-hidden="true" className="ml-1 text-destructive">*</span>
        </label>
        <Textarea id="exclude_reason" name="exclude_reason" value={reason} aria-invalid={tooLong || undefined} onChange={(event) => setReason(event.target.value)} />
        <p className={tooLong ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{tooLong ? workspace.tooLong : workspace.excludeDialog.helper}</p>
      </div>
    </AppDialog>
  );
}
