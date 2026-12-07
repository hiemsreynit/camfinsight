"use client";

import { FileTextIcon } from "lucide-react";
import { useState } from "react";
import { AppDialog } from "@/components/shared/app-dialog";
import { Money } from "@/components/shared/money";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { Invoice } from "@/lib/types/invoices";
import { cn } from "@/lib/utils";
import { fill, labels, paymentDialog } from "./content";
import { daysOverdue, dayOf, shownStatus } from "./rules";

export function ChooseInvoiceDialog({ open, invoices, onClose, onContinue }: { open: boolean; invoices: Invoice[]; onClose: () => void; onContinue: (invoice_id: string) => void }) {
  const [picked, setPicked] = useState("");
  // Each opening starts on the first invoice
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) setPicked("");
  }
  const current = invoices.some((invoice) => invoice.invoice_id === picked) ? picked : (invoices[0]?.invoice_id ?? "");
  return (
    <AppDialog
      icon={<FileTextIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={paymentDialog.chooseTitle}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" onClick={onClose}>
            {paymentDialog.chooseClose}
          </Button>
          <Button type="button" className="h-10 px-4" disabled={current === ""} onClick={() => onContinue(current)}>
            {paymentDialog.chooseContinue}
          </Button>
        </>
      }
    >
      <RadioGroup aria-label={paymentDialog.chooseTitle} value={current} onValueChange={(next) => setPicked(String(next))} className="flex flex-col gap-2">
        {invoices.map((invoice) => {
          const days = shownStatus(invoice) === "OVERDUE" ? daysOverdue(invoice) : 0;
          return (
            <label
              key={invoice.invoice_id}
              data-choice={invoice.invoice_id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 text-sm transition-colors hover:bg-muted/50",
                "has-[[data-checked]]:border-primary has-[[data-checked]]:bg-accent/60",
                "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              )}
            >
              <RadioGroupItem value={invoice.invoice_id} aria-label={invoice.invoice_number} className="mt-0.5" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium" title={invoice.invoice_number}>
                  {invoice.invoice_number}
                </span>
                <span className="text-xs text-muted-foreground">{fill(paymentDialog.chooseLine, { issued: dayOf(invoice.invoice_date), due: dayOf(invoice.due_date) })}</span>
                {days > 0 ? <span className="text-xs text-destructive">{fill(days === 1 ? paymentDialog.chooseOverdueOne : paymentDialog.chooseOverdue, { n: days })}</span> : null}
              </span>
              <span className="shrink-0 font-numeric tabular-nums" data-balance={invoice.invoice_id}>
                <Money amount={invoice.balance_due} currency={invoice.currency} />
              </span>
            </label>
          );
        })}
      </RadioGroup>
    </AppDialog>
  );
}
