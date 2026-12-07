"use client";

import { Undo2Icon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { phnomPenhDay, formatDay } from "@/lib/format";
import type { Receipt } from "@/lib/types/receipts";
import { readProblems } from "@/lib/api/receipt-normalizers";
import { reverseReceiptAction } from "./actions";
import { fill, labels, receiptDetails, receiptMessages } from "./content";
import { reasonProblem } from "./receipt-values";
import { receiptAmount } from "./rules";

/**
 * Reverses a posted receipt: one opposite transaction, dated today, with a reason. The reason's two problems
 * show under the field (the server's 400 maps to the same text). A refusal for the receipt as it is (matched to a statement
 * line, today's period signed off) shows as an alert in the open dialog. A refusal that means the receipt changed meanwhile
 * (not posted any more, or already reversed) closes the dialog: the page shows the server's text as an alert and reads the
 * receipt again, which is then Reversed. A turned-off account or category never blocks a reversal.
 */
export function ReverseExpenseDialog({ receipt, onClose, onReversed, onGone, onStale }: { receipt: Pick<Receipt, "receipt_id" | "receipt_code" | "original_amount" | "original_currency" | "account_name">; onClose: () => void; onReversed: () => void; onGone: () => void; onStale: (notice: string) => void }) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [serverReason, setServerReason] = useState<string | null>(null);
  const copy = receiptDetails.reverseDialog;
  const amount = receiptAmount(receipt.original_amount, receipt.original_currency, labels.dash);
  const account = receipt.account_name ?? "";
  const problem = touched ? (reasonProblem(reason) ?? serverReason) : serverReason;
  const today = formatDay(phnomPenhDay(new Date()));

  const close = () => onClose();

  const submit = async () => {
    setTouched(true);
    setRefusal(null);
    setServerReason(null);
    if (reasonProblem(reason) !== null) return;
    setPending(true);
    try {
      const result = await reverseReceiptAction(receipt.receipt_id, reason.trim());
      if (result.ok) {
        notify({ title: result.message ?? fill(receiptMessages.reversed, { receipt: receipt.receipt_code, amount, account }) });
        onReversed();
        return;
      }
      if (result.status === 404) {
        onGone();
        return;
      }
      if (result.code === "VALIDATION_FAILED") {
        // The server's 400 maps to the same text as the check here: M13 (REQUIRED) or M21 (TOO_LONG)
        const first = readProblems(result.data).find((item) => item.field === "reason");
        setServerReason(first?.problem === "TOO_LONG" ? receiptMessages.reasonTooLong : first?.problem === "REQUIRED" ? receiptMessages.reasonEmpty : result.message || receiptMessages.reasonEmpty);
      } else if (result.code === "RECEIPT_NOT_REVERSIBLE" || result.code === "TRANSACTION_ALREADY_REVERSED") {
        // Not posted any more (M30), or someone reversed it a moment ago (M26): an alert on the page, and it reads again
        onStale(result.message || receiptMessages.onlyPostedReversible);
        return;
      } else {
        // M14 (matched to a statement line) and M23 (today's period is signed off) stay in the open dialog
        setRefusal(result.message || receiptDetails.reverseRefused);
      }
    } catch {
      setRefusal(receiptDetails.reverseRefused);
    }
    setPending(false);
  };

  return (
    <AppDialog
      icon={<Undo2Icon />}
      iconTone="destructive"
      open
      onOpenChange={(next) => !next && close()}
      pending={pending}
      closeLabel={labels.close}
      title={copy.title}
      description={fill(copy.subtitle, { receipt: receipt.receipt_code, amount, account })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={() => void submit()}>
            {copy.confirm}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="expense_reason" className="text-sm font-medium">
          {copy.reason}
        </label>
        <Textarea id="expense_reason" name="reason" value={reason} aria-invalid={problem ? true : undefined} onChange={(event) => setReason(event.target.value)} />
        <p className={problem ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>{problem ?? copy.helper}</p>
      </div>
      <p className="text-sm text-muted-foreground">{fill(copy.note, { date: today })}</p>
      {refusal ? (
        <Alert variant="destructive" data-tone="error" className="border-destructive/40 bg-destructive/5">
          <AlertDescription>{refusal}</AlertDescription>
        </Alert>
      ) : null}
    </AppDialog>
  );
}
