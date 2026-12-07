"use client";

import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { Receipt } from "@/lib/types/receipts";
import { discardReceiptAction } from "./actions";
import { receiptAmount } from "./rules";
import { fill, labels, receiptDetails, receiptForm, receiptMessages, statusLabels } from "./content";

/** What "{receipt} was removed. Nothing was counted." says, with the vendor when there is one */
export const removedText = (receipt: Pick<Receipt, "receipt_code" | "vendor_name">) =>
  receipt.vendor_name?.trim() ? fill(receiptMessages.removed, { receipt: receipt.receipt_code, vendor: receipt.vendor_name.trim() }) : fill(receiptMessages.removedNoVendor, { receipt: receipt.receipt_code });

/**
 * Discards an unposted receipt: the receipt, its lines and its file are deleted and nothing was counted. A receipt that
 * is already gone (another discard won) is a 404 and a receipt that was posted meanwhile is refused as not editable: in
 * both the page is told, so it shows what is there now.
 */
export function DiscardReceiptDialog({
  receipt,
  fromDuplicate = false,
  onClose,
  onDiscarded,
  onGone,
  onStale,
}: {
  receipt: Pick<Receipt, "receipt_id" | "receipt_code" | "vendor_name" | "original_amount" | "original_currency" | "status">;
  /** Opened from the possible-duplicate panel: says the same expense is already saved */
  fromDuplicate?: boolean;
  onClose: () => void;
  onDiscarded: (message: string) => void;
  onGone: () => void;
  /** The receipt changed under us (M09): the page reads it again and shows the server's text */
  onStale: (notice?: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const copy = receiptDetails.discardDialog;

  const discard = async () => {
    setPending(true);
    setRefusal(null);
    try {
      const result = await discardReceiptAction(receipt.receipt_id);
      if (result.ok) {
        onDiscarded(result.message ?? removedText(receipt));
        return;
      }
      if (result.status === 404) {
        onGone();
        return;
      }
      if (result.code === "RECEIPT_NOT_EDITABLE") {
        onStale(result.message);
        return;
      }
      setRefusal(result.message || receiptForm.saveFailed);
    } catch {
      setRefusal(receiptForm.saveFailed);
    }
    setPending(false);
  };

  return (
    <AppDialog
      icon={<Trash2Icon />}
      iconTone="destructive"
      open
      onOpenChange={(next) => !next && onClose()}
      pending={pending}
      closeLabel={labels.close}
      title={fill(copy.title, { receipt: receipt.receipt_code })}
      description={fill(copy.subtitle, { vendor: receipt.vendor_name ?? labels.dash, amount: receiptAmount(receipt.original_amount, receipt.original_currency, labels.dash), status: statusLabels[receipt.status] })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {labels.cancel}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={() => void discard()}>
            {copy.confirm}
          </PendingButton>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">{fromDuplicate ? receiptForm.discardDuplicate : copy.text}</p>
      {refusal ? (
        <Alert variant="destructive" data-tone="error" className="border-destructive/40 bg-destructive/5">
          <AlertDescription>{refusal}</AlertDescription>
        </Alert>
      ) : null}
    </AppDialog>
  );
}
