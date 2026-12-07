"use client";

import { useState } from "react";
import { CheckCircle2Icon, SendIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { formatMoney } from "@/lib/money";
import { formatMonth } from "@/lib/format";
import { fill, labels, workspace } from "./content";
import { submitReconciliation, type ReconciliationDetail } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";
import { useViewer } from "./use-viewer";

export function SubmitDialog({ detail, onClose }: { detail: ReconciliationDetail; onClose: () => void }) {
  const { rows: businessRows } = useBusinessRows();
  const viewer = useViewer(null);
  const call = useFinanceCall();
  const [unexplained, setUnexplained] = useState<number | null>(null);
  const { reconciliation: rec, account, totals, lines } = detail;
  const pending = call.isPending("submit");
  const period = formatMonth(rec.period_month);
  const uncategorised = lines.filter((item) => item.line.match_status === "MATCHED" && !item.record?.category_id).length;
  const rows = [
    { key: "matched", label: workspace.checklist.matched, value: fill(workspace.checklistValue.matched, { matched: totals.lines_matched, total: totals.lines_total }) },
    { key: "excluded", label: workspace.checklist.excluded, value: fill(workspace.checklistValue.excluded, { n: totals.counts.excluded }) },
    { key: "flagged", label: workspace.checklist.flagged, value: fill(workspace.checklistValue.flagged, { n: totals.counts.discrepancy }) },
    { key: "difference", label: workspace.checklist.difference, value: formatMoney(totals.difference, account.currency) },
    { key: "categories", label: workspace.checklist.categories, value: uncategorised === 0 ? workspace.checklistValue.categoriesAll : fill(workspace.checklistValue.categoriesSome, { n: uncategorised }) },
  ];

  const submit = () =>
    call.run("submit", (current, caller) => submitReconciliation(current, caller, rec.reconciliation_id), {
      onOk: onClose,
      onError: (answer) => {
        if (answer.code === "DIFFERENCE_UNEXPLAINED") {
          setUnexplained((answer.data as unknown as { unexplained: number }).unexplained);
          return true;
        }
        if (answer.code === "LINES_UNRESOLVED") {
          onClose();
          return true;
        }
      },
    });

  return (
    <AppDialog
      icon={<SendIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={workspace.submitDialog.title}
      description={fill(viewer.canSignOff ? workspace.submitDialog.owner : workspace.submitDialog.manager, { account: account.account_name, period, owner: businessUserName(businessRows, businessRows.owner.user_id) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {workspace.submitDialog.keepWorking}
          </Button>
          <PendingButton type="button" compact pending={pending} onClick={submit}>
            <SendIcon aria-hidden="true" />
            {workspace.submitDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <ul data-slot="checklist" className="flex flex-col gap-2 text-sm">
        {rows.map((row) => (
          <li key={row.key} data-item={row.key} className="flex items-start gap-2 wrap-anywhere">
            <CheckCircle2Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            <span className="flex flex-col">
              <span className="text-xs text-muted-foreground">{row.label}</span>
              <span>{row.value}</span>
            </span>
          </li>
        ))}
      </ul>
      {unexplained !== null ? (
        <div role="alert" data-slot="unexplained" className="flex flex-col gap-0.5 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <span className="font-medium">{workspace.differenceUnexplained.title}</span>
          <span className="text-muted-foreground">{fill(workspace.differenceUnexplained.text, { amount: formatMoney(unexplained, account.currency) })}</span>
        </div>
      ) : null}
      <div className="rounded-lg border border-primary/20 bg-accent p-3 text-sm text-accent-foreground">{workspace.submitDialog.text}</div>
    </AppDialog>
  );
}
