"use client";

import { useState } from "react";
import { HandCoinsIcon } from "lucide-react";
import { AppDialog } from "@/components/shared/app-dialog";
import { PendingButton } from "@/components/shared/pending-button";
import { notify } from "@/components/shared/toaster";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { accountsFor } from "@/features/item-management/rules";
import { formatMoney } from "@/lib/money";
import type { Invoice } from "@/lib/types/invoices";
import { usePending } from "@/lib/use-pending";
import { fill, labels, refundDialog } from "./content";
import { refundOverpaymentAction } from "./actions";
import { customerDisplayName } from "./queries";
import { round2 } from "./rules";
import { useSalesRows } from "./sales-rows-provider";

/** The owner pays back what a customer paid above an invoice's total: it leaves an account, and the invoice becomes Paid */
export function RefundOverpaymentDialog({ invoice, open, onClose }: { invoice: Invoice; open: boolean; onClose: () => void }) {
  const { rows, reload } = useSalesRows();
  const { rows: finance } = useFinanceRows();
  const { pending, run } = usePending(0);
  const [pick, setPick] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const customer = rows.customers.find((row) => row.customer_id === invoice.customer_id);
  const extra = round2(invoice.amount_paid - invoice.total_amount);
  const extraText = formatMoney(extra, invoice.currency);
  const accounts = accountsFor(finance.accounts, invoice.branch_id, invoice.currency);
  // An account that holds less than the refund can't pay it back: it is shown, greyed out, with what it holds
  const canPay = (row: (typeof accounts)[number]) => row.current_balance >= extra;
  const account = accounts.some((row) => row.financial_account_id === pick && canPay(row)) ? pick : "";
  const label = (row: (typeof accounts)[number]) => fill(refundDialog.accountOption, { name: row.account_name, balance: formatMoney(row.current_balance, invoice.currency) });

  function submit() {
    if (pending || account === "") return;
    setAnswer(null);
    run(async () => {
      const result = await refundOverpaymentAction(invoice.invoice_id, account);
      if (!result.ok) {
        setAnswer(result.message);
        return;
      }
      await reload();
      notify({ title: fill(refundDialog.done, { amount: extraText, invoice_number: invoice.invoice_number }) });
      onClose();
    });
  }

  return (
    <AppDialog
      icon={<HandCoinsIcon />}
      closeLabel={labels.close}
      open={open}
      onOpenChange={(next) => !next && !pending && onClose()}
      pending={pending}
      className="sm:max-w-md"
      title={refundDialog.title}
      description={fill(refundDialog.detail, { customer_name: customer ? customerDisplayName(customer) : "The customer", amount: extraText, invoice_number: invoice.invoice_number })}
      footer={
        <>
          <Button type="button" variant="outline" className="h-10 px-4" disabled={pending} onClick={onClose}>
            {refundDialog.cancel}
          </Button>
          <PendingButton type="button" compact pending={pending} disabled={account === ""} onClick={submit}>
            {fill(refundDialog.confirm, { amount: extraText })}
          </PendingButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {answer ? (
          <p role="alert" data-tone="error" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            {answer}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{refundDialog.amount}</span>
          <p className="text-lg font-semibold">{extraText}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">{refundDialog.from}</span>
          <Select
            value={account === "" ? null : account}
            items={accounts.map((row) => ({ value: row.financial_account_id, label: label(row) }))}
            onValueChange={(next) => next !== null && setPick(String(next))}
          >
            <SelectTrigger data-size="field" className="h-10 w-full" aria-required="true">
              <SelectValue placeholder={refundDialog.choose} />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {accounts.map((row) => (
                <SelectItem key={row.financial_account_id} value={row.financial_account_id} disabled={!canPay(row)} className="min-h-10">
                  {label(row)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {accounts.length > 0 && !accounts.some(canPay) ? <p className="text-sm text-muted-foreground">{refundDialog.noFunds}</p> : null}
          {accounts.length === 0 ? <p className="text-sm text-muted-foreground">{fill(refundDialog.noAccount, { currency: invoice.currency })}</p> : null}
        </div>
      </div>
    </AppDialog>
  );
}
