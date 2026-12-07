"use client";

import Link from "next/link";
import { useState } from "react";
import { CopyIcon, Trash2Icon } from "lucide-react";
import { Money } from "@/components/shared/money";
import { PendingButton } from "@/components/shared/pending-button";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDay } from "@/lib/format";
import type { TransactionResponse } from "@/lib/api/banking";
import { getBankTransactionAction } from "@/features/banking/actions";
import type { ReceiptDetail } from "@/lib/types/receipts";
import type { Currency } from "@/lib/types/financial-accounts";
import { cn } from "@/lib/utils";
import { getReceiptAction } from "./actions";
import { fill, labels, receiptForm, receiptMessages, statusLabels } from "./content";
import { MatchingTransactionSheet } from "./matching-transaction-sheet";
import { counterpartyOf, duplicateView } from "./receipt-state";
import { receiptAmount } from "./rules";
import { useRemote } from "./use-remote";

type Side = { heading: string; name: string | null; date: string | null; amount: number | null; currency: Currency | null; detail: string };

function SideCard({ side }: { side: Side }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card p-3 text-sm wrap-anywhere">
      <span className="text-xs font-medium text-muted-foreground">{side.heading}</span>
      <span className="font-medium">{side.name ?? labels.dash}</span>
      <span>{side.date ? formatDay(side.date) : labels.dash}</span>
      {side.currency && side.amount !== null ? <Money amount={side.amount} currency={side.currency} /> : <span className="font-numeric tabular-nums">{receiptAmount(side.amount, null)}</span>}
      <span className="text-xs text-muted-foreground">{side.detail}</span>
    </div>
  );
}

/**
 * What a possible-duplicate receipt matches, and the two ways out (spec §4d). The compare view depends on what the server
 * leaves in the receipt, never on the role: a match inside the caller's scope (`SAME_SCOPE`) is read and shown beside this
 * receipt; one outside a manager's branch (`OTHER_BRANCH`) is only a warning, with no link and no details; a match that is
 * gone leaves the warning text alone.
 */
export function ReceiptDuplicatePanel({ detail, pending, onNotDuplicate, onDiscard }: { detail: ReceiptDetail; pending: "not-duplicate" | "discard" | null; onNotDuplicate: () => void; onDiscard: () => void }) {
  const view = duplicateView(detail);
  const receiptMatch = useRemote(`match-receipt:${view.kind === "receipt" ? view.id : ""}`, () => getReceiptAction(view.kind === "receipt" ? view.id : ""), view.kind === "receipt");
  const transactionMatch = useRemote(`match-transaction:${view.kind === "transaction" ? view.id : ""}`, () => getBankTransactionAction(view.kind === "transaction" ? view.id : ""), view.kind === "transaction");
  const [sheet, setSheet] = useState<TransactionResponse | null>(null);
  const match = view.kind === "receipt" ? receiptMatch : transactionMatch;
  // A match that is no longer there is the same as no match kept: the warning text alone
  const gone = (view.kind === "receipt" || view.kind === "transaction") && match.state === "error" && match.error?.status === 404;
  const compare = (view.kind === "receipt" || view.kind === "transaction") && !gone;

  const mine: Side = { heading: receiptForm.thisReceipt, name: detail.vendor_name, date: detail.receipt_date, amount: detail.original_amount, currency: detail.original_currency, detail: detail.receipt_code };
  const other: Side | null =
    view.kind === "receipt" && receiptMatch.data
      ? { heading: receiptForm.alreadySaved, name: receiptMatch.data.vendor_name, date: receiptMatch.data.receipt_date, amount: receiptMatch.data.original_amount, currency: receiptMatch.data.original_currency, detail: `${fill(receiptForm.matchKindReceipt, { code: receiptMatch.data.receipt_code })} · ${statusLabels[receiptMatch.data.status]}` }
      : view.kind === "transaction" && transactionMatch.data
        ? { heading: receiptForm.alreadySaved, name: counterpartyOf(transactionMatch.data), date: transactionMatch.data.transaction_date, amount: transactionMatch.data.original_amount, currency: transactionMatch.data.original_currency, detail: `${fill(receiptForm.matchKindTransaction, { reference: transactionMatch.data.reference_number ?? transactionMatch.data.transaction_id })} · ${statusLabels[transactionMatch.data.status]}` }
        : null;

  return (
    <section data-slot="duplicate-panel" className="flex flex-col gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-danger-ink">
          <CopyIcon aria-hidden="true" className="size-3.5 text-destructive" />
          {receiptForm.duplicateTitle.title}
        </span>
        <p className="text-sm text-muted-foreground">{receiptForm.duplicateTitle.text}</p>
      </div>

      {view.kind === "other_branch" ? <p className="text-sm">{receiptMessages.otherBranchDuplicate}</p> : null}
      {view.kind === "unknown" || gone ? <p className="text-sm">{receiptMessages.possibleDuplicate}</p> : null}

      {compare ? (
        match.state === "loading" ? (
          <div className="grid gap-3 md:grid-cols-2" aria-busy="true" aria-label={receiptForm.matchLoading}>
            <Skeleton className="h-24 rounded-lg" />
            <Skeleton className="h-24 rounded-lg" />
          </div>
        ) : match.state === "error" ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-destructive">{receiptForm.matchFailed}</p>
            <Button type="button" variant="outline" className="h-10 px-4" onClick={match.reload}>
              {labels.tryAgain}
            </Button>
          </div>
        ) : other ? (
          <>
            <p className="text-sm">{receiptMessages.possibleDuplicate}</p>
            <div className="grid gap-3 md:grid-cols-2">
              <SideCard side={other} />
              <SideCard side={mine} />
            </div>
            <div>
              {view.kind === "receipt" ? (
                <Link href={`/financial-records/receipts/${view.id}`} className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
                  {receiptForm.openMatchingReceipt}
                </Link>
              ) : transactionMatch.data ? (
                <Button type="button" variant="outline" className="h-10 px-4" onClick={() => setSheet(transactionMatch.data)}>
                  {receiptForm.openMatchingTransaction}
                </Button>
              ) : null}
            </div>
          </>
        ) : null
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" className="h-10 gap-2 border-destructive/40 px-4 text-destructive" disabled={pending !== null} onClick={onDiscard}>
          <Trash2Icon aria-hidden="true" />
          {receiptForm.sameExpense}
        </Button>
        <PendingButton type="button" compact variant="outline" pending={pending === "not-duplicate"} disabled={pending !== null && pending !== "not-duplicate"} onClick={onNotDuplicate}>
          {receiptForm.notDuplicate}
        </PendingButton>
      </div>
      <MatchingTransactionSheet transaction={sheet} onClose={() => setSheet(null)} />
    </section>
  );
}
