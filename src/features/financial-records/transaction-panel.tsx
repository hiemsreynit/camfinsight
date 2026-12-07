"use client";

import Link from "next/link";
import { useFinanceRows } from "@/components/layout/finance-rows-provider";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/lib/format";
import { accountOf } from "@/lib/finance-figures";
import { billHref, billName } from "./bill-row";
import { fill, labels, transactionPanel as t } from "./content";
import { MoneyCell } from "./money-cell";
import { receiptHref } from "./receipt-row";
import { getTransaction } from "./financial-service";
import { useViewer } from "./use-viewer";

export function TransactionPanel({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { rows } = useFinanceRows();
  const viewer = useViewer(null);

  const answer = id !== null && viewer.user !== null ? getTransaction(rows, { user: viewer.user }, id) : null;
  const transaction = answer?.data ?? null;
  const account = transaction ? accountOf(rows, transaction.financial_account_id) : undefined;
  const category = transaction ? rows.categories.find((row) => row.category_id === transaction.category_id) : undefined;
  const branch = transaction ? viewer.branches.find((row) => row.branch_id === transaction.branch_id) : undefined;

  // The record the transaction came from: a payment's bill or a receipt's expense, also through a reversal
  const origin = transaction ? (transaction.reverses_transaction_id ?? transaction.transaction_id) : null;
  const payment = origin ? rows.payments.find((row) => row.transaction_id === origin) : undefined;
  const bill = payment ? rows.bills.find((row) => row.bill_id === payment.bill_id) : undefined;
  const receipt = origin && !bill ? rows.receipts.find((row) => row.transaction_id === origin) : undefined;
  const source = bill ? { href: billHref(bill.bill_id), text: fill(t.openBill, { bill: billName(bill) }) } : receipt ? { href: receiptHref(receipt), text: fill(t.openReceipt, { receipt: receipt.receipt_code }) } : null;

  return (
    <Sheet open={id !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" className="gap-4 overflow-y-auto p-5 wrap-anywhere sm:max-w-md" data-slot="transaction-panel">
        <SheetHeader className="p-0 pr-12">
          <SheetTitle className="text-base font-semibold">{t.title}</SheetTitle>
          <SheetDescription>{t.readOnly}</SheetDescription>
        </SheetHeader>
        {transaction === null ? (
          <p className="text-sm text-muted-foreground">{t.notFound}</p>
        ) : (
          <dl className="flex flex-col gap-3 text-sm">
            <Row label={t.date}>{formatDate(`${transaction.transaction_date}T12:00:00+07:00`)}</Row>
            <Row label={t.amount}>
              <MoneyCell amount={transaction.original_amount} currency={transaction.original_currency} usd={transaction.usd_equivalent} align="left" />
            </Row>
            <Row label={t.account}>
              {account ? (
                <span className="flex flex-col">
                  <span>{account.account_name}</span>
                  {account.account_number_last4 ? <span className="text-xs text-muted-foreground">{`•••• ${account.account_number_last4}`}</span> : null}
                </span>
              ) : (
                labels.dash
              )}
            </Row>
            <Row label={t.category}>{category?.category_name ?? labels.dash}</Row>
            <Row label={t.branch}>{branch?.branch_name ?? labels.dash}</Row>
            <Row label={t.source}>{t.sources[transaction.source]}</Row>
            {transaction.description ? <Row label={t.description}>{transaction.description}</Row> : null}
            {transaction.reference_number ? <Row label={t.reference}>{transaction.reference_number}</Row> : null}
            {source ? (
              <Row label={t.record}>
                <Link href={source.href} onClick={onClose} className="text-primary underline-offset-4 hover:underline">
                  {source.text}
                </Link>
              </Row>
            ) : null}
          </dl>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b pb-3 last:border-b-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

