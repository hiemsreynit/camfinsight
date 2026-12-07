"use client";

import { notify } from "@/components/shared/toaster";
import { useBusinessRows } from "@/components/layout/business-rows-provider";
import { businessUserName } from "@/lib/business-rows";
import { DecisionNoteDialog } from "./decision-note-dialog";
import { fill, review } from "./content";
import { returnReconciliationToPreparer, type ReconciliationDetail } from "./financial-service";

export function ReturnDialog({ detail, onClose }: { detail: ReconciliationDetail; onClose: () => void }) {
  const { rows } = useBusinessRows();
  const preparer = businessUserName(rows, detail.reconciliation.prepared_by);
  const isOwn = detail.reconciliation.prepared_by === rows.owner.user_id;
  return (
    <DecisionNoteDialog
      field="return_note"
      title={fill(review.returnDialog.title, { name: preparer })}
      intro={isOwn ? review.returnDialog.textOwn : fill(review.returnDialog.text, { first: preparer.split(" ")[0] })}
      label={review.returnDialog.label}
      helper={review.returnDialog.helper}
      empty={review.returnDialog.empty}
      confirm={review.returnDialog.confirm}
      call={(rows, caller, note) => returnReconciliationToPreparer(rows, caller, detail.reconciliation.reconciliation_id, { return_note: note })}
      onDone={(note) => notify({ title: fill(review.returned.title, { name: preparer }), text: fill(review.returned.text, { note }) })}
      onClose={onClose}
    />
  );
}
