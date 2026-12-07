"use client";

import { useState } from "react";
import { BadgeCheckIcon, CheckIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { formatMonth } from "@/lib/format";
import { fill, labels, review, workspace } from "./content";
import { signOffReconciliation, type ReconciliationDetail } from "./financial-service";
import { useFinanceCall } from "./use-finance-call";

export function SignOffDialog({ detail, onClose }: { detail: ReconciliationDetail; onClose: () => void }) {
  const { rows: businessRows } = useBusinessRows();
  const call = useFinanceCall();
  const [ticked, setTicked] = useState(false);
  const { reconciliation: rec, account, totals, lines } = detail;
  const currency = account.currency;
  const period = formatMonth(rec.period_month);
  const month = period.split(" ")[0];
  const preparer = businessUserName(businessRows, rec.prepared_by);
  const needsReview = totals.counts.excluded > 0 || lines.some((item) => item.line.created_transaction);
  const pending = call.isPending("sign-off");
  const submit = () => call.run("sign-off", (current, caller) => signOffReconciliation(current, caller, rec.reconciliation_id), { onOk: onClose });

  return (
    <AppDialog
      icon={<BadgeCheckIcon />}
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={review.signOffDialog.title}
      description={`${account.account_name} · ${period} · ${fill(review.preparedBy, { name: preparer })}`}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={needsReview && !ticked} onClick={submit}>
            <CheckIcon aria-hidden="true" />
            {review.signOffDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-3 text-sm">
          {[
            [workspace.statementBalance, totals.statement_balance],
            [workspace.camfinsightBalance, totals.camfinsight_balance],
            [workspace.difference, totals.difference],
          ].map(([label, amount]) => (
            <div key={String(label)} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd><Money amount={Number(amount)} currency={currency} className="font-medium wrap-anywhere" /></dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <p className="font-medium">{review.signOffDialog.will}</p>
          <ul data-slot="effects" className="flex flex-col gap-1">
            {[fill(review.signOffDialog.lock, { period }), fill(review.signOffDialog.mark, { month }), ...(rec.prepared_by === businessRows.owner.user_id ? [] : [fill(review.signOffDialog.notify, { name: preparer })])].map((effect) => (
              <li key={effect} className="flex items-start gap-2">
                <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                {effect}
              </li>
            ))}
          </ul>
        </div>
        {needsReview ? (
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={ticked} onCheckedChange={(checked) => setTicked(checked === true)} disabled={pending} className="mt-0.5" />
            <span>{review.signOffDialog.reviewed}</span>
          </label>
        ) : null}
      </div>
    </AppDialog>
  );
}

