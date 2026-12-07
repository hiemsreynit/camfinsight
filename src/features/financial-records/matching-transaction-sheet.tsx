"use client";

import { Money } from "@/components/shared/money";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/lib/format";
import type { TransactionResponse } from "@/lib/api/banking";
import { counterpartyOf } from "./receipt-state";
import { labels, matchingTransaction as copy, statusLabels } from "./content";

/**
 * The expense a possible-duplicate receipt looks like, read-only. The transaction is read by the compare
 * panel, which passes it in; this sheet only shows it. Nothing here can change it.
 */
export function MatchingTransactionSheet({ transaction, onClose }: { transaction: TransactionResponse | null; onClose: () => void }) {
  return (
    <Sheet open={transaction !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent side="right" className="gap-4 overflow-y-auto p-5 wrap-anywhere sm:max-w-md" data-slot="matching-transaction">
        <SheetHeader className="p-0 pr-12">
          <SheetTitle className="text-base font-semibold">{copy.title}</SheetTitle>
          <SheetDescription>{copy.description}</SheetDescription>
        </SheetHeader>
        {transaction ? (
          <dl className="flex flex-col gap-3 text-sm">
            <Row label={copy.date}>{formatDate(`${transaction.transaction_date}T12:00:00+07:00`)}</Row>
            <Row label={copy.amount}>
              <Money amount={transaction.original_amount} currency={transaction.original_currency} />
            </Row>
            <Row label={copy.account}>{transaction.account_name ?? labels.dash}</Row>
            <Row label={copy.category}>{transaction.category_name ?? labels.dash}</Row>
            <Row label={copy.counterparty}>{counterpartyOf(transaction) ?? labels.dash}</Row>
            {transaction.reference_number ? <Row label={copy.reference}>{transaction.reference_number}</Row> : null}
            {transaction.description ? <Row label={copy.memo}>{transaction.description}</Row> : null}
            <Row label={copy.status}>{statusLabels[transaction.status] ?? transaction.status}</Row>
          </dl>
        ) : null}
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
