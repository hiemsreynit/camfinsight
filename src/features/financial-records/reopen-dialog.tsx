"use client";

import { notify } from "@/components/shared/toaster";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { formatMonth } from "@/lib/format";
import { DecisionNoteDialog } from "./decision-note-dialog";
import { fill, review } from "./content";
import { reopenSignedOff, type ReconciliationDetail } from "./financial-service";

export function ReopenDialog({ detail, onClose }: { detail: ReconciliationDetail; onClose: () => void }) {
  const { rows } = useBusinessRows();
  const { reconciliation: rec, account } = detail;
  const period = formatMonth(rec.period_month);
  const preparer = businessUserName(rows, rec.prepared_by);
  return (
    <DecisionNoteDialog
      field="reopen_reason"
      title={fill(review.reopenDialog.title, { period })}
      description={fill(review.reopenDialog.sub, { account: account.account_name, name: businessUserName(rows, rec.signed_off_by) })}
      label={review.reopenDialog.label}
      helper={fill(review.reopenDialog.helper, { preparer })}
      empty={review.reopenDialog.empty}
      confirm={review.reopenDialog.confirm}
      call={(rows, caller, note) => reopenSignedOff(rows, caller, rec.reconciliation_id, { reopen_reason: note })}
      onDone={() => notify({ title: review.reopened.title, text: fill(review.reopened.text, { period, preparer }) })}
      onClose={onClose}
    />
  );
}
