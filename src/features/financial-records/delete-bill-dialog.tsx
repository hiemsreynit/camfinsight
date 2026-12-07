"use client";

import { Trash2Icon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import type { Bill } from "@/lib/types/bills";
import { billName } from "./bill-row";
import { billDetails, fill, labels } from "./content";
import { deleteBillAction } from "./actions";
import { useState } from "react";

export function DeleteBillDialog({ bill, open, onClose, onDeleted }: { bill: Bill; open: boolean; onClose: () => void; onDeleted: (message: { title: string; text: string }) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = billName(bill);
  const amount = bill.total_amount > 0 ? formatMoney(bill.total_amount, bill.currency) : formatMoney(0, bill.currency);
  return (
    <AppDialog
      icon={<Trash2Icon />}
      iconTone="destructive"
      open={open}
      onOpenChange={(next) => !next && onClose()}
      pending={saving}
      closeLabel={labels.close}
      title={fill(billDetails.deleteDialog.title, { bill: name })}
      description={fill(billDetails.deleteDialog.subtitle, { supplier: bill.supplier_name, amount })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={saving} onClick={onClose}>
            {billDetails.keepDraft}
          </Button>
          <PendingButton
            type="button"
            compact
            variant="destructive"
            pending={saving}
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void deleteBillAction(bill.bill_id).then((result) => {
                if (result.ok) onDeleted({ title: billDetails.deleted.title, text: fill(billDetails.deleted.text, { bill: name, supplier: bill.supplier_name }) });
                else setError(result.message);
              }).catch((reason) => setError(reason instanceof Error ? reason.message : "Bill could not be deleted.")).finally(() => setSaving(false));
            }}
          >
            {billDetails.delete}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{billDetails.deleteDialog.text}</p>
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    </AppDialog>
  );
}
