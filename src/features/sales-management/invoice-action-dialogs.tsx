"use client";

import { CircleXIcon, Trash2Icon } from "lucide-react";
import { Field } from "@base-ui/react/field";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { RequiredMark } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatQuantity } from "@/lib/format";
import type { Invoice, InvoiceItem } from "@/lib/types/invoices";
import { fill, invoiceDetails, labels, messages } from "./content";
import type { InvoiceActionsController, InvoiceDialogState } from "./use-invoice-actions";

function finalFocusOf(opener: HTMLElement | null | undefined) {
  return () => {
    if (opener && opener.isConnected && opener.offsetParent !== null) return opener;
    return Array.from(document.querySelectorAll<HTMLElement>("h1")).find((heading) => heading.offsetParent !== null) ?? true;
  };
}

function Refusal({ text }: { text: string }) {
  return (
    <p role="alert" data-tone="error" data-slot="action-error" className="text-sm text-destructive">
      {text}
    </p>
  );
}

export function InvoiceActionDialogs({
  controller,
  invoice,
  lines,
  branchName,
  user_id,
}: {
  controller: InvoiceActionsController;
  invoice: Invoice;
  lines: InvoiceItem[];
  branchName: string;
  user_id: string;
}) {
  const { pending, close } = controller;
  const [last, setLast] = useState<InvoiceDialogState>(controller.state);
  if (controller.state && controller.state !== last) setLast(controller.state);
  const state = controller.state ?? last;
  const [reason, setReason] = useState("");
  // Each opening starts with an empty reason
  const [reasonFor, setReasonFor] = useState(controller.state);
  if (controller.state !== reasonFor) {
    setReasonFor(controller.state);
    setReason("");
  }
  if (!state) return null;
  const open = controller.state !== null;
  const common = { closeLabel: labels.close, open, pending, onOpenChange: (next: boolean) => !next && close(), finalFocus: finalFocusOf(state.opener) };

  if (state.kind === "delete") {
    return (
      <AppDialog
        icon={<Trash2Icon />}
        iconTone="destructive"
        {...common}
        title={invoiceDetails.deleteDraftTitle}
        description={fill(messages.deleteDraft, { invoice_number: invoice.invoice_number })}
        footer={
          <>
            <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
              {labels.cancel}
            </Button>
            <PendingButton type="button" compact variant="destructive" pending={pending} onClick={controller.remove}>
              {invoiceDetails.deleteDraft}
            </PendingButton>
          </>
        }
      >
        {controller.error ? <Refusal text={controller.error} /> : null}
      </AppDialog>
    );
  }

  const itemLines = lines.filter((line) => line.item_id);
  return (
    <AppDialog
      icon={<CircleXIcon />}
      iconTone="destructive"
      {...common}
      title={invoiceDetails.cancelTitle}
      description={fill(messages.cancelInvoice, { invoice_number: invoice.invoice_number, branch_name: branchName })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={close}>
            {invoiceDetails.keepInvoice}
          </Button>
          <PendingButton type="button" compact variant="destructive" pending={pending} onClick={() => controller.cancel(reason, user_id)}>
            {invoiceDetails.cancelInvoice}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {itemLines.length > 0 ? (
          <ul className="flex flex-col gap-1 rounded-lg bg-muted/50 p-3 text-sm" data-slot="stock-back">
            {itemLines.map((line) => (
              <li key={line.invoice_item_id} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate" title={line.description}>
                  {line.description}
                </span>
                <span className="shrink-0 font-numeric tabular-nums">+{formatQuantity(line.quantity)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <Field.Root name="cancel_reason" disabled={pending} className="flex flex-col items-stretch gap-1.5">
          <div className="flex items-baseline gap-2">
            <Field.Label className="text-sm font-medium">{invoiceDetails.reasonLabel}</Field.Label>
            <RequiredMark />
          </div>
          <Field.Control
            render={<Textarea name="cancel_reason" autoComplete="off" rows={3} className="min-h-20" aria-invalid={controller.reasonError ? true : undefined} aria-required="true" value={reason} onChange={(event) => setReason(event.target.value)} />}
          />
          {controller.reasonError ? <p className="text-sm text-destructive">{controller.reasonError}</p> : null}
        </Field.Root>
        {controller.error ? <Refusal text={controller.error} /> : null}
      </div>
    </AppDialog>
  );
}
