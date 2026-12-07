"use client";

import { Undo2Icon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatDay } from "@/lib/format";
import { formatMoney, convert } from "@/lib/money";
import { displayedStatus, statusFor } from "@/lib/finance-figures";
import type { Bill, BillPayment } from "@/lib/types/bills";
import { billName } from "./bill-row";
import { paymentAmount } from "./payment-amount";
import { fill, labels, payments as copy, billForm } from "./content";
import { LIMITS } from "./rules";
import { reverseBillPaymentAction } from "./actions";

export function ReversePaymentDialog({ bill, payment, payments, onClose, onChanged }: {
  bill: Bill;
  payment: BillPayment;
  payments: BillPayment[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const name = billName(bill);
  const amount = paymentAmount(payment.original_amount, payment.original_currency, payment.exchange_rate, [bill.currency]).text;
  const inBill = convert(payment.original_amount, payment.original_currency, bill.currency, payment.exchange_rate);
  const balanceAfter = Math.min(bill.total_amount, bill.balance_due + inBill);
  const statusAfter = displayedStatus({
    ...bill,
    balance_due: balanceAfter,
    status: statusFor(bill.total_amount, bill.total_amount - balanceAfter, bill.currency),
  });
  const trimmed = reason.trim();
  const error = touched && trimmed === "" ? copy.reverseDialog.empty : trimmed.length > LIMITS.note ? billForm.tooLong : undefined;

  const submit = async () => {
    setTouched(true);
    setFailure(null);
    if (trimmed === "" || trimmed.length > LIMITS.note || pending) return;
    setPending(true);
    try {
      const result = await reverseBillPaymentAction(payment.bill_payment_id, { reversal_reason: trimmed });
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      onChanged();
      onClose();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "The payment could not be reversed.");
    } finally {
      setPending(false);
    }
  };

  return (
    <AppDialog
      icon={<Undo2Icon />}
      iconTone="destructive"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={copy.reverseDialog.title}
      description={fill(copy.reverseDialog.subtitle, { bill: name, amount, account: payment.financial_account_id, date: formatDay(payment.payment_date) })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={submit}>
            {copy.reverseDialog.confirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reversal_reason" className="text-sm font-medium">
          {copy.reverseDialog.reason}
        </label>
        <Textarea
          id="reversal_reason"
          name="reversal_reason"
          value={reason}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setReason(event.target.value)}
        />
        <p className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{error ?? copy.reverseDialog.helper}</p>
      </div>
      <p className="text-sm text-muted-foreground">{fill(copy.reverseDialog.note, { amount: formatMoney(inBill, bill.currency), balance: formatMoney(balanceAfter, bill.currency), status: statusAfter.toLowerCase().replaceAll("_", " ") })}</p>
      <p className="text-xs text-muted-foreground">{payments.filter((row) => row.status === "ACTIVE").length === 1 ? "This is the bill's only active payment." : `The bill has ${payments.filter((row) => row.status === "ACTIVE").length} active payments.`}{" Reversing it puts its amount back on the bill's balance."}</p>
      {failure ? <p role="alert" className="text-sm text-destructive">{failure}</p> : null}
    </AppDialog>
  );
}
