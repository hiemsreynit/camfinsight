"use client";

import { CircleXIcon, ShieldAlertIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Bill, BillPayment } from "@/lib/types/bills";
import { billName } from "./bill-row";
import { billDetails, billForm, fill, labels } from "./content";
import { LIMITS } from "./rules";
import { cancelBillAction } from "./actions";

export function CancelBillDialog({ bill, payments, onClose, onReverse, onChanged }: { bill: Bill; payments: BillPayment[]; onClose: () => void; onReverse: (payment_id: string) => void; onChanged: () => void }) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const active = payments.filter((payment) => payment.status === "ACTIVE").sort((a, b) => b.created_at.localeCompare(a.created_at));
  const latest = active[0];
  const name = billName(bill);
  const total = formatMoney(bill.total_amount, bill.currency);
  const trimmed = reason.trim();
  const error = touched && trimmed === "" ? billDetails.cancelDialog.empty : trimmed.length > LIMITS.note ? billForm.tooLong : undefined;
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (latest) {
    const text = fill(billDetails.blocked.text, { amount: formatMoney(latest.original_amount, latest.original_currency), account: "", date: formatDay(latest.payment_date) });
    return (
      <AppDialog
        icon={<ShieldAlertIcon />}
        iconTone="warning"
        open
        onOpenChange={(next) => !next && onClose()}
        closeLabel={labels.close}
        title={billDetails.blocked.title}
        description={fill(billDetails.blocked.subtitle, { bill: name, n: active.length, payments: active.length === 1 ? "payment" : "payments", total })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
              {labels.close}
            </Button>
            <Button type="button" className="h-10 px-4" onClick={() => onReverse(latest.bill_payment_id)}>
              {billDetails.reversePayment}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">{active.length > 1 ? `${text.replace(/, then cancel the bill\.$/, "")}${billDetails.blocked.others}, then cancel the bill.` : text}</p>
      </AppDialog>
    );
  }

  const submit = () => {
    setTouched(true);
    if (trimmed === "" || trimmed.length > LIMITS.note) return;
    setPending(true);
    void cancelBillAction(bill.bill_id, { cancellation_reason: trimmed }).then((result) => {
      if (result.ok) { onChanged(); onClose(); }
      else setFailure(result.message);
    }).catch((reason) => setFailure(reason instanceof Error ? reason.message : "Bill could not be cancelled.")).finally(() => setPending(false));
  };
  return (
    <AppDialog
      icon={<CircleXIcon />}
      iconTone="destructive"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={fill(billDetails.cancelDialog.title, { bill: name })}
      description={fill(billDetails.cancelDialog.subtitle, { supplier: bill.supplier_name, amount: total })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {billDetails.keepBill}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={submit}>
            {billDetails.cancel}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="cancel_reason" className="text-sm font-medium">
          {billDetails.cancelDialog.reason}
        </label>
        <Textarea id="cancel_reason" name="cancel_reason" value={reason} aria-invalid={error ? true : undefined} onChange={(event) => setReason(event.target.value)} />
        <p className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{error ?? billDetails.cancelDialog.helper}</p>
      </div>
      <p className="text-sm text-muted-foreground">{billDetails.cancelDialog.note}</p>
      {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
    </AppDialog>
  );
}
