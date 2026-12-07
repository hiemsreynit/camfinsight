"use client";

import { UnlinkIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import type { StatementLine } from "@/lib/types/reconciliations";
import type { Transaction } from "@/lib/types/transactions";
import { fill, labels, workspace } from "./content";
import { lineAction, lineRequest } from "./financial-service";
import { useLineCall } from "./use-line-call";

export function UnmatchDialog({ reconciliation_id, line, record, onClose }: { reconciliation_id: string; line: StatementLine; record: Transaction | null; onClose: () => void }) {
  const call = useLineCall();
  const pending = call.isPending("unmatch");
  const submit = () => call.run("unmatch", (current, caller) => lineAction(current, caller, reconciliation_id, line.statement_line_id, "unmatch", lineRequest(caller, line)), { onOk: onClose });
  return (
    <AppDialog
      icon={<UnlinkIcon />}
      iconTone="warning"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={workspace.unmatchDialog.title}
      description={fill(workspace.unmatchDialog.sub, { line: line.description, record: record?.description ?? record?.reference_number ?? labels.dash })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={submit}>
            {workspace.unmatch}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{line.created_transaction ? workspace.unmatchDialog.createdText : workspace.unmatchDialog.text}</p>
    </AppDialog>
  );
}
